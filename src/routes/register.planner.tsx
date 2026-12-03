import { createFileRoute, redirect } from "@tanstack/react-router";
import { PLANNER_CATEGORY } from "@/lib/planner";

export const Route = createFileRoute("/register/planner")({
  // Planners register through the vendor form: same `vendor` role, same review, plus the
  // planner credential fields that appear once `Event Planner` is the chosen category. Old
  // links keep working by landing on the form with the category already selected.
  beforeLoad: () => {
    throw redirect({ to: "/register/vendor", search: { category: PLANNER_CATEGORY }, replace: true });
  },
});
