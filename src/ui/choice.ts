/** One option in a toolbar drop-down (see ToolChoice) */
export interface Choice<V extends string> {
  readonly value: V;
  readonly label: string;
  readonly hint?: string;
}
