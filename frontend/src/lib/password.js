/*
  Rough strength hint for the sign-up form (0 to 4). It is only a guide:
  the backend validators (length, common passwords, similarity...) decide.
 */
export function passwordStrength(password) {
  if (typeof password !== "string" || password.length === 0) return { score: 0, label: "" };

  let score = 0;

  if (password.length >= 10) score += 1;
  if (password.length >= 14) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score += 1;
  if (new Set(password).size < 5) score = Math.min(score, 1);

  return { score, label: ["Muy débil", "Débil", "Aceptable", "Buena", "Fuerte"][score] };
}
