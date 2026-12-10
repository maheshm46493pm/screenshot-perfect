import { createFileRoute } from "@tanstack/react-router";
import { ReportForm } from "@/components/report-form";
import { PageHeader } from "@/components/ui-bits";

export const Route = createFileRoute("/_authenticated/report/found")({
  head: () => ({
    meta: [
      { title: "Report a Found Item | The Lost & Found Detective" },
      { name: "description", content: "Found something on campus? Help the AI detective return it to its owner." },
    ],
  }),
  component: ReportFound,
});

function ReportFound() {
  const { user } = Route.useRouteContext();
  return (
    <>
      <PageHeader
        title="Report a found item"
        text="Thank you for helping. The detective will look for the owner right away."
      />
      <ReportForm kind="found" userId={user.id} />
    </>
  );
}
