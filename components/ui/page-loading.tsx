/** Fills the screen, so the footer does not jump when the page arrives. */
export function PageLoading({ message }: { message: string }) {
  return (
    <div className="min-h-screen">
      <p role="status">{message}</p>
    </div>
  );
}
