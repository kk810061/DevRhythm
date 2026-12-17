// Devicon folder for each language name the platforms report.
const LANGUAGE_ICONS = {
  "C++": "cplusplus", C: "c", Java: "java", Python: "python", Python3: "python", "C#": "csharp",
  JavaScript: "javascript", TypeScript: "typescript", PHP: "php", Swift: "swift", Kotlin: "kotlin",
  Dart: "dart", Go: "go", Ruby: "ruby", Scala: "scala", Rust: "rust", Racket: "racket", Erlang: "erlang",
  Elixir: "elixir", MySQL: "mysql", "MS SQL Server": "microsoftsqlserver", Oracle: "oracle",
  PostgreSQL: "postgresql", Pandas: "pandas", Bash: "bash", Haskell: "haskell", OCaml: "ocaml", Perl: "perl",
};
// Black logos that need lightening on a dark background.
const MONO_ICONS = new Set(["rust"]);

/** Each language as its logo and a count: problems solved in it, or another `unit` such as "repository". */
export function LanguageList({ languages, unit = "problem", label = "Problems solved per language" }) {
  if (!languages?.length) return null;
  return (
    <ul className="lc-langs lc-lang-list" aria-label={label}>
      {languages.map((l) => {
        const icon = LANGUAGE_ICONS[l.name];
        const count = Number(l.count).toLocaleString();
        return (
          <li key={l.name} title={`${l.name}: ${count} ${l.count === 1 ? unit : unit.replace(/y$/, "ie") + "s"}`}>
            {icon ? (
              <img
                src={`https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/${icon}/${icon}-original.svg`}
                alt={l.name}
                className={MONO_ICONS.has(icon) ? "is-mono" : undefined}
                loading="lazy"
                draggable={false}
              />
            ) : (
              <span className="lc-lang-name">{l.name}</span>
            )}
            <strong>{count}</strong>
          </li>
        );
      })}
    </ul>
  );
}
