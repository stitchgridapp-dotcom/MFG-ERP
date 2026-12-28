import JobDetailView from "@/components/hr/JobDetailView";

export default async function JobDetailPage({ params }) {
  const { jobId } = await params;
  return <JobDetailView jobId={jobId} />;
}
