import { LoginLink, SignupLink } from "./login-link";

export function CallToAction() {
  return (
    <section className="mx-auto max-w-[1240px] px-4 py-24 sm:px-6 lg:px-8 lg:py-32">
      <div className="glass relative overflow-hidden rounded-[36px] bg-ground px-6 py-16 text-center sm:px-12 sm:py-20">
        <div aria-hidden className="glow-brand absolute -top-56 left-1/2 size-[640px] -translate-x-1/2" />
        <div aria-hidden className="glow-action absolute -right-40 -bottom-64 size-[560px]" />
        <div className="relative mx-auto max-w-2xl">
          <h2 className="text-[34px] leading-[1.05] font-light tracking-tight text-balance sm:text-[46px]">
            Bring every location&apos;s reviews into one calm inbox
          </h2>
          <p className="mt-5 text-lg text-ink/65">
            Create an account in a minute, or log in to see what is waiting for you.
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <SignupLink size="lg" />
            <LoginLink size="lg" />
          </div>
        </div>
      </div>
    </section>
  );
}
