import { createContext, ReactNode, useContext } from "react";
import type { BreadcrumbGroupProps } from "@cloudscape-design/components/breadcrumb-group";
import type { FlashbarProps } from "@cloudscape-design/components/flashbar";

export type NoticeInput = {
  type: FlashbarProps.Type;
  header: ReactNode;
  content?: ReactNode;
  id?: string;
};

export interface ConsoleContextValue {
  notify: (notice: NoticeInput) => void;
  copyToClipboard: (label: string, text: string) => void;
  openHelp: (title: string, body: ReactNode) => void;
  setBreadcrumbs: (items: BreadcrumbGroupProps.Item[]) => void;
  region: string;
  endpoint: string;
  account: string;
}

const noop = () => {};

export const ConsoleContext = createContext<ConsoleContextValue>({
  notify: noop,
  copyToClipboard: noop,
  openHelp: noop,
  setBreadcrumbs: noop,
  region: "us-east-1",
  endpoint: "https://127.0.0.1:9297",
  account: "000000000000",
});

export function useConsole(): ConsoleContextValue {
  return useContext(ConsoleContext);
}
