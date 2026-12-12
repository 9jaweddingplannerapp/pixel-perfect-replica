import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { createOpenAI } from "@ai-sdk/openai";
import { streamText } from "ai";
import type { Database } from "@/integrations/supabase/types";
import { AI_SYSTEM, aiErrorMessage, aiModel, planDetails } from "@/lib/ai";
import { RATE_LIMITS, retryHint } from "@/lib/rate-limit";

/**
 * Streaming AI planner.
 *
 * The old server function awaited the whole completion, so a long Nigerian wedding plan sat on
 * a spinner for half a minute and then appeared all at once. This is a real server route: the
 * reply is streamed as server-sent events while it is generated, and the finished assistant
 * message is written to `ai_messages` when the stream closes.
 *
 * Authentication is the caller's own Supabase access token, verified here with `getClaims()`,
 * and every read and write below runs on that token — so RLS still decides which plan the
 * account may talk about. The AI key never leaves the server.
 */

const encoder = new TextEncoder();

function event(payload: Record<string, unknown>): Uint8Array {
  return encoder.encode(`data: ${JSON.stringify(payload)}\n\n`);
}

function fail(message: string, status: number) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

export const Route = createFileRoute("/api/ai/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const url = process.env.SUPABASE_URL;
        const key = process.env.SUPABASE_PUBLISHABLE_KEY;
        if (!url || !key) return fail("Supabase is not configured on this deployment", 503);

        const auth = request.headers.get("authorization") ?? "";
        const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
        if (token.split(".").length !== 3) return fail("Sign in to use the AI planner", 401);

        const supabase = createClient<Database>(url, key, {
          global: { headers: { Authorization: `Bearer ${token}` } },
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data: claims, error: claimError } = await supabase.auth.getClaims(token);
        if (claimError || !claims?.claims?.sub) return fail("Your session expired — sign in again", 401);

        let body: { planId?: string; conversationId?: string; message?: string };
        try {
          body = await request.json();
        } catch {
          return fail("Invalid request body", 400);
        }
        const planId = typeof body.planId === "string" ? body.planId : "";
        const message = typeof body.message === "string" ? body.message.trim() : "";
        if (!planId) return fail("Missing wedding plan", 400);
        if (!message || message.length > 4000) return fail("Message must be 1–4000 characters", 400);

        // The daily cap lives in the database; this stops a script from bursting it.
        const rule = RATE_LIMITS.aiChat;
        const { data: allowed, error: limitError } = await supabase.rpc("rate_limit_hit", {
          _bucket: rule.bucket,
          _subject: null,
          _max: rule.max,
          _window_seconds: rule.windowSeconds,
        });
        if (limitError) return fail(limitError.message, 503);
        if (allowed !== true) return fail(`${rule.message} ${retryHint(rule)}`, 429);

        const { data: plan, error: planError } = await supabase
          .from("wedding_plans")
          .select("*")
          .eq("id", planId)
          .maybeSingle();
        if (planError || !plan) return fail("Wedding plan not found", 404);

        let conversationId = typeof body.conversationId === "string" ? body.conversationId : "";
        if (!conversationId) {
          const { data: created, error } = await supabase
            .from("ai_conversations")
            .insert({ plan_id: plan.id, title: message.slice(0, 60) })
            .select("id")
            .single();
          if (error || !created) return fail(error?.message ?? "Could not start the conversation", 400);
          conversationId = created.id;
        }

        const { error: insertError } = await supabase.from("ai_messages").insert({
          conversation_id: conversationId,
          plan_id: plan.id,
          role: "user",
          content: message,
        });
        if (insertError) return fail(insertError.message, 400);

        const { data: history } = await supabase
          .from("ai_messages")
          .select("role, content")
          .eq("conversation_id", conversationId)
          .order("created_at")
          .limit(40);

        const aiKey = process.env.LOVABLE_API_KEY;
        if (!aiKey) return fail("AI is not available right now.", 503);

        const provider = createOpenAI({
          baseURL: "https://ai.gateway.lovable.dev/v1",
          apiKey: aiKey,
          headers: { "Lovable-API-Key": aiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
        });

        const stream = new ReadableStream<Uint8Array>({
          async start(controller) {
            let reply = "";
            try {
              const result = streamText({
                model: provider.responses(aiModel()),
                instructions: `${AI_SYSTEM}\n\nWedding details: ${planDetails(plan)}`,
                messages: (history ?? []).map((m) => ({
                  role: m.role as "user" | "assistant",
                  content: m.content,
                })),
                providerOptions: {
                  openai: {
                    store: false,
                    forceReasoning: true,
                    reasoningEffort: "low",
                    reasoningSummary: "auto",
                    include: ["reasoning.encrypted_content"],
                  },
                },
              });

              // The conversation id goes first so the page can bind its history entry
              // even if the model is slow to produce a token.
              controller.enqueue(event({ conversationId }));

              for await (const chunk of result.textStream) {
                if (!chunk) continue;
                reply += chunk;
                controller.enqueue(event({ delta: chunk }));
              }

              if (!reply.trim()) {
                controller.enqueue(event({ error: "The AI returned an empty answer. Please try again." }));
              } else {
                await supabase.from("ai_messages").insert({
                  conversation_id: conversationId,
                  plan_id: plan.id,
                  role: "assistant",
                  content: reply,
                });
                await supabase
                  .from("ai_conversations")
                  .update({ updated_at: new Date().toISOString() })
                  .eq("id", conversationId);
                controller.enqueue(event({ done: true, conversationId, reply }));
              }
            } catch (error) {
              console.error("AI error", (error as Error)?.message ?? error);
              controller.enqueue(event({ error: aiErrorMessage(error) }));
            } finally {
              controller.close();
            }
          },
        });

        return new Response(stream, {
          headers: {
            "content-type": "text/event-stream; charset=utf-8",
            "cache-control": "no-store, no-transform",
            connection: "keep-alive",
            "x-accel-buffering": "no",
          },
        });
      },
    },
  },
});
