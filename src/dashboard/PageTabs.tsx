import { useImperativeHandle, useState, type Ref } from 'react';
import { ViewTabs, type ViewTabOption } from '../components/ViewTabs';

export interface PageTabsHandle {
  /** Highlights a page before the dashboard has settled on it (swipe, spring). */
  show: (id: string) => void;
}

/**
 * Page tabs of the dashboard. They keep the highlighted page themselves: while a swipe is running the
 * dashboard must not re-render, but the tab has to switch together with the page under the finger.
 */
export function PageTabs({
  ref,
  options,
  pageId,
  ariaLabel,
  onChange,
}: {
  ref: Ref<PageTabsHandle>;
  options: readonly ViewTabOption<string>[];
  pageId: string;
  ariaLabel: string;
  onChange: (id: string) => void;
}) {
  const [shown, setShown] = useState(pageId);
  useImperativeHandle(ref, () => ({ show: setShown }), []);
  return (
    <ViewTabs options={options} value={options.some((o) => o.id === shown) ? shown : pageId} ariaLabel={ariaLabel} onChange={onChange} />
  );
}
