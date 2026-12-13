export function SectionHeading({ title, intro }: { title: string; intro?: string }) {
  return (
    <div className="max-w-2xl">
      <h2 className="text-[34px] leading-[1.05] font-light tracking-tight text-balance sm:text-[46px]">
        {title}
      </h2>
      {intro && <p className="mt-5 text-lg leading-relaxed text-white/65">{intro}</p>}
    </div>
  );
}
