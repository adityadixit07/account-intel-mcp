/**
 * Tool registration helper. Every tool is a *thin adapter*: this wrapper handles the
 * cross-cutting concerns uniformly — required-scope enforcement (authorization),
 * domain-error → safe MCP error mapping, and structured+text output — so each tool
 * file contains only its input/output shape and a one-line call into a service.
 */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { RequestHandlerExtra } from "@modelcontextprotocol/sdk/shared/protocol.js";
import type {
  ServerRequest,
  ServerNotification,
  CallToolResult,
} from "@modelcontextprotocol/sdk/types.js";
import type { ZodRawShape, infer as ZodInfer, ZodObject } from "zod";
import { z } from "zod";
import { AppError, ForbiddenError, UnauthorizedError } from "../errors.js";
import { logger } from "../logger.js";

type Extra = RequestHandlerExtra<ServerRequest, ServerNotification>;

export interface ToolDefinition<In extends ZodRawShape, Out> {
  name: string;
  title: string;
  description: string;
  requiredScope: string;
  inputShape: In;
  outputShape: ZodRawShape;
  run: (args: ZodInfer<ZodObject<In>>, ctx: { clientId?: string; scopes: string[] }) => Out | Promise<Out>;
}

/** Identity helper so each tool file gets full type-inference of `run`'s args from `inputShape`. */
export function defineTool<In extends ZodRawShape, Out>(def: ToolDefinition<In, Out>): ToolDefinition<In, Out> {
  return def;
}

function toErrorResult(err: unknown) {
  if (err instanceof AppError) {
    return { content: [{ type: "text" as const, text: `[${err.code}] ${err.message}` }], isError: true };
  }
  logger.error({ err }, "Unhandled error in tool");
  return { content: [{ type: "text" as const, text: "[INTERNAL] An unexpected error occurred" }], isError: true };
}

export function registerTool<In extends ZodRawShape, Out>(
  server: McpServer,
  def: ToolDefinition<In, Out>,
): void {
  const handler = async (args: Record<string, unknown>, extra: Extra): Promise<CallToolResult> => {
    try {
      const auth = extra.authInfo;
      if (!auth) throw new UnauthorizedError();
      if (!auth.scopes.includes(def.requiredScope)) throw new ForbiddenError(def.requiredScope);

      // Defensive re-validation (the SDK validates too; this guarantees typed args).
      const parsed = z.object(def.inputShape).parse(args) as ZodInfer<ZodObject<In>>;
      const result = await def.run(parsed, { clientId: auth.clientId, scopes: auth.scopes });

      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        structuredContent: result as Record<string, unknown>,
      };
    } catch (err) {
      return toErrorResult(err);
    }
  };

  // Cast: the wrapper's handler is structurally compatible, but TS can't unify a
  // generic handler with registerTool's per-tool conditional callback type.
  server.registerTool(
    def.name,
    {
      title: def.title,
      description: def.description,
      inputSchema: def.inputShape,
      outputSchema: def.outputShape,
    },
    handler as never,
  );
}
