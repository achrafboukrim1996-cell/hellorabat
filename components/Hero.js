const img = "/images/hero/tour-hassan";

// The headline stands between two layers of the same photo: the full scene behind it, the tower and columns in front.
export default function Hero({ t, children }) {
  return (
    <section className="hero">
      <div className="hero-stage">
        <div className="hero-scene">
          <picture>
            <source media="(max-width: 520px)" type="image/avif" srcSet={`${img}-mobile.avif`} />
            <source media="(max-width: 520px)" type="image/webp" srcSet={`${img}-mobile.webp`} />
            <source type="image/avif" srcSet={`${img}.avif`} />
            <img className="hero-img" src={`${img}.webp`} alt={t.alt} width="2048" height="1152" fetchPriority="high" />
          </picture>
          <div className="hero-veil" />
          <h1>
            <span className="hero-kicker">{t.kicker}</span>{" "}
            <span className="hero-title"><span>{t.words[0]}</span> <span>{t.words[1]}</span></span>
          </h1>
          <div className="hero-front" />
          <div className="hero-floor" />
        </div>
      </div>
      {children}
    </section>
  );
}
