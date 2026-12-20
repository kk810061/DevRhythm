/** The contest section for an account without a rating, or whose rating history didn't load. */
export function NoContestRating({ children, link }) {
  return (
    <section className="cf-no-contests">
      <header className="lc-section-head">
        <h3>Contests</h3>
      </header>
      <p className="lc-empty">
        {children}
        {link ? (
          <>
            {" "}
            <a href={link.href} target="_blank" rel="noreferrer">
              {link.text}
            </a>
          </>
        ) : null}
      </p>
    </section>
  );
}
