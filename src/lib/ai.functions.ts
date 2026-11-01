import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createOpenAI } from "@ai-sdk/openai";
import { streamText } from "ai";

const SYSTEM = `You are the 9Ja Wedding Planner AI assistant, an expert in Nigerian weddings (traditional rites such as introduction, engagement/igba nkwu/idana, church or court white weddings, receptions, aso ebi, and regional customs across Yoruba, Igbo, Hausa, Edo, Urhobo, Efik and other cultures).
Rules:
- Use the couple's saved wedding details provided below.
- Every cost you give is an ESTIMATE in Nigerian naira unless the plan uses another currency. Label them clearly as estimates.
- Never invent vendor names, quotes, availability, or claim any booking has been made.
- Be practical, warm and concise. Use markdown headings and bullet lists.
When asked for a full plan, include: overview, estimated budget with categories, required vendor categories, timeline, checklist, guest-planning guidance, payment schedule, cost-saving tips, cultural considerations and next steps.`;

export const chatWithPlanner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { planId: string; conversationId?: string; message: string }) => {
    if (!d.message || d.message.length > 4000) throw new Error("Message must be 1–4000 characters");
    return d;
  })
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: plan, error: pe } = await supabase.from("wedding_plans").select("*").eq("id", data.planId).maybeSingle();
    if (pe || !plan) throw new Error("Wedding plan not found");

    let convId = data.conversationId;
    if (!convId) {
      const { data: c, error } = await supabase
        .from("ai_conversations")
        .insert({ plan_id: plan.id, title: data.message.slice(0, 60) })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      convId = c.id;
    }

    const { error: ue } = await supabase.from("ai_messages").insert({ conversation_id: convId, plan_id: plan.id, role: "user", content: data.message });
    if (ue) throw new Error(ue.message);

    const { data: history } = await supabase
      .from("ai_messages")
      .select("role, content")
      .eq("conversation_id", convId)
      .order("created_at")
      .limit(40);

    const details = `Couple: ${plan.couple_names}; Hashtag: ${plan.hashtag ?? "-"}; Type: ${plan.wedding_type}; Date: ${plan.wedding_date ?? "not set"}; Location: ${[plan.venue, plan.city, plan.state].filter(Boolean).join(", ")}; Guests: ${plan.guest_count ?? "unknown"}; Total budget: ${plan.total_budget} ${plan.currency}; Already paid: ${plan.amount_paid}; Cultural requirements: ${plan.cultural_requirements ?? "-"}; Priorities: ${plan.priorities ?? "-"}; Notes: ${plan.notes ?? "-"}`;

    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("AI is not available right now.");
    const provider = createOpenAI({
      baseURL: "https://ai.gateway.lovable.dev/v1",
      apiKey: key,
      headers: { "Lovable-API-Key": key, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
    });
    let reply = "";
    try {
      const result = streamText({
        model: provider.responses("openai/gpt-6-astra"),
        instructions: `${SYSTEM}\n\nWedding details: ${details}`,
        messages: (history ?? []).map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
        providerOptions: {
          openai: { store: false, forceReasoning: true, reasoningEffort: "low", reasoningSummary: "auto", include: ["reasoning.encrypted_content"] },
        },
      });
      reply = (await result.text).trim();
    } catch (e) {
      const msg = String((e as Error)?.message ?? e);
      if (msg.includes("429")) throw new Error("The AI is busy. Please try again in a minute.");
      if (msg.includes("402")) throw new Error("AI usage limit reached for this app.");
      console.error("AI error", msg);
      throw new Error("AI is unavailable right now. Please try again.");
    }
    if (!reply) throw new Error("The AI returned an empty answer. Please try again.");

    await supabase.from("ai_messages").insert({ conversation_id: convId, plan_id: plan.id, role: "assistant", content: reply });
    await supabase.from("ai_conversations").update({ updated_at: new Date().toISOString() }).eq("id", convId);
    return { conversationId: convId, reply };
  });
