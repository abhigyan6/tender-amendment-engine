import { Heart } from 'lucide-react'

const contributors = [
  { name: 'Harsh Gupta', profile: 'https://www.linkedin.com/in/harsh-gupta-56612b344/' },
  { name: 'Abhigyan Dwivedi', profile: 'https://www.linkedin.com/in/abhigyan-dwivedi' },
  { name: 'Bilal Ahmed', profile: 'https://www.linkedin.com/in/bilal-ahmed-seven/' },
  { name: 'Harsh Gupta', profile: 'https://www.linkedin.com/in/harsh-gupta-9555hg/' },
]

export function Footer() {
  return (
    <footer className="mt-auto border-t border-slate-200 bg-white/60 px-4 py-3 text-center text-[13px] text-slate-600">
      <div className="mx-auto flex max-w-5xl flex-col items-center justify-center gap-1 lg:flex-row lg:gap-2">
        <span className="inline-flex items-center gap-1.5">
          Made with <Heart aria-hidden className="size-4 fill-rose-500 text-rose-500" />
          <span className="sr-only">love</span> by
        </span>
        <ul className="grid grid-cols-2 gap-x-4 sm:flex sm:gap-0">
          {contributors.map(({ name, profile }, index) => (
            <li key={profile} className="flex items-center justify-center">
              {index > 0 && (
                <span aria-hidden className="mx-2 hidden text-slate-400 sm:inline">
                  ·
                </span>
              )}
              <a
                href={profile}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded py-2 font-medium text-slate-800 hover:underline underline-offset-4 hover:text-teal-700 hover:decoration-teal-600 focus-visible:outline-2 focus-visible:outline-teal-600"
              >
                {name}
              </a>
            </li>
          ))}
        </ul>
        <span>
          for{' '}
          <a
            href="https://www.goabuilds.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block rounded py-2 font-semibold text-teal-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-teal-600"
          >
            Goa Buildathon 27
          </a>
        </span>
      </div>
    </footer>
  )
}
