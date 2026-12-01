import openapiSpec from "../../../public/openapi.json";

export const runtime = "nodejs";

export async function GET() {
  return Response.json(openapiSpec, {
    headers: {
      "Cache-Control": "public, max-age=300",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
