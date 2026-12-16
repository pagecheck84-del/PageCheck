type SearchParams = Record<string, string | string[] | undefined>;

export function Feedback({ params }: { params: SearchParams }) {
  const error = typeof params.error === "string" ? params.error : null;
  const status = typeof params.status === "string" ? params.status : null;

  if (!error && !status) {
    return null;
  }

  return (
    <p role={error ? "alert" : "status"}>
      {error ? `Error: ${error}` : status}
    </p>
  );
}
