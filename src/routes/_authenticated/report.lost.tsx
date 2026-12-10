import { createFileRoute } from "@tanstack/react-router";
import { ReportForm } from "@/components/report-form";
import { PageHeader } from "@/components/ui-bits";

export const Route = createFileRoute("/_authenticated/report/lost")({
  head: () => ({
    meta: [
      { title: "Report a Lost Item | The Lost & Found Detective" },
      { name: "description", content: "Tell the AI detective what you lost and where you last saw it." },
    ],
  }),
  component: ReportLost,
});

function ReportLost() {
  const { user } = Route.useRouteContext();
  return (
    <>
      <PageHeader
        title="Report a lost item"
        text="The more detail you give, the faster the detective can find a match."
      />
      <ReportForm kind="lost" userId={user.id} />
    </>
  );
}
