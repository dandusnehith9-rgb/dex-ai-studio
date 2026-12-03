export type UpdateState = {
  phase:
    | "checking"
    | "current"
    | "disabled"
    | "offline"
    | "available"
    | "downloading"
    | "verifying"
    | "installing";
  installed: string;
  version?: string;
  received?: number;
  total?: number;
  message?: string;
};
