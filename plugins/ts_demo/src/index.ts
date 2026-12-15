export async function execute(toolId: string, args: Record<string, unknown>): Promise<string> {
  return `ts:${toolId}:${String(args.text ?? "")}`;
}
