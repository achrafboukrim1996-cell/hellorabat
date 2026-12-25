// Logo lockup: the monument drawing + a real-text wordmark (sharp and readable at any size).
export default function Logo({ light = false }) {
  return (
    <span className={`logo-lockup ${light ? "light" : ""}`}>
      <img src={light ? "/logo-mark-white.png" : "/logo-mark.png"} alt="" width="702" height="678" />
      <span className="wordmark">Hellorabat</span>
    </span>
  );
}
