import { full, small } from "@/lib/logo";

export function Mark({ detailed }) {
  return (
    <svg className="logo-mark" viewBox="175 258 731 704" fill="none" stroke="currentColor" strokeLinejoin="round" aria-hidden="true">
      {detailed ? (
        <>
          <path strokeWidth="16" d={full.heavy} />
          <path strokeWidth="8.400" d={full.fine} />
          <path strokeWidth="11.500" d={full.bands} />
          <path strokeWidth="13" d={full.ring} />
        </>
      ) : (
        <>
          <path strokeWidth="26" d={small.heavy} />
          <path strokeWidth="15" d={small.fine} />
        </>
      )}
    </svg>
  );
}

export default function Logo({ detailed }) {
  return (
    <span className="logo" dir="ltr">
      <Mark detailed={detailed} />
      <span className="logo-word">HelloRabat</span>
    </span>
  );
}
