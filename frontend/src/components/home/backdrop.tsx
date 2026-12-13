/** Grid and soft glows behind the top of the page. */
export function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[1100px]">
      <div className="home-grid absolute inset-0" />
      <div className="glow-brand absolute -top-64 right-[-15%] size-[900px]" />
      <div className="glow-action absolute top-[35%] -left-72 size-[700px]" />
    </div>
  );
}
