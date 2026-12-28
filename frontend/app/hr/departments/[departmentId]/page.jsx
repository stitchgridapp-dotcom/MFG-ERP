import DepartmentDetailView from "@/components/hr/DepartmentDetailView";

export default async function DepartmentDetailPage({ params }) {
  const { departmentId } = await params;
  return <DepartmentDetailView departmentId={departmentId} />;
}
