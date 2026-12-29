import "@testing-library/jest-dom/vitest";

// Unit tests must run without live provider credentials. CI also sets this,
// but local `npm run test` should not fail when .env.local is absent.
process.env.SKIP_ENV_VALIDATION ??= "true";
