export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // API: Check database connection
    if (url.pathname === "/api/health") {
      try {
        const result = await env.DB.prepare(
          "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
        ).all();

        return Response.json({
          status: "success",
          database: "connected",
          tables: result.results
        });
      } catch (error) {
        return Response.json({
          status: "error",
          message: error.message
        }, { status: 500 });
      }
    }

    // Serve website files
    return env.ASSETS.fetch(request);
  }
};
