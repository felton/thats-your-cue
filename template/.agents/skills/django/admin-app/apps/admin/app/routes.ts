import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/users.tsx"),
  route("users/:id", "routes/user.tsx"),
  route("login", "routes/login.tsx"),
] satisfies RouteConfig;
