module.exports = {
  content: ["./src/**/*.{tsx,ts}"],
  theme: { extend: { colors: Object.fromEntries(["background", "foreground", "card", "chrome", "muted", "muted-foreground", "primary", "primary-hover", "primary-soft", "primary-foreground", "border", "ring", "success", "destructive"].map(name => [name, `hsl(var(--${name}) / <alpha-value>)`])), borderRadius: { md: "var(--radius)", sm: "calc(var(--radius) - 2px)" }, boxShadow: { sm: "var(--shadow-sm)" } } },
};
