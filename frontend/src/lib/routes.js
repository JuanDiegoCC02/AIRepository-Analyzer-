// Every route of the app in one place.

export const ROUTES = {
  home: "/",
  login: "/login",
  register: "/register",
  dashboard: "/dashboard",
  analyze: "/analyze",
  repositories: "/repositories",
  repository: (id) => `/repositories/${encodeURIComponent(id)}`,
  compare: "/compare",
};
