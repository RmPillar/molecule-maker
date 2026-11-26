/** One option in a toolbar drop-down to pick from (see ToolChoice) */
export interface Choice<V extends string> {
  readonly value: V;
  readonly label: string;
  readonly hint?: string;
}

/** One action in a toolbar drop-down (see ToolMenu) */
export interface MenuAction {
  readonly label: string;
  readonly hint?: string;
  readonly shortcut?: string;
  readonly run: () => void;
}
