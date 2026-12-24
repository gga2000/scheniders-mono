"use client";

import { LazyPart } from "@/components/layout/lazy-part";
import { useUpgradeStore } from "@/store/use-upgrade-store";

const loadUpgradePanel = () => import("./upgrade-panel").then((m) => m.UpgradePanel);

const NO_PROPS = {};

/** The one upgrade panel on every page, downloaded when a locked tool or a reached limit first opens it. */
export function UpgradePanelHost() {
    const open = useUpgradeStore((s) => s.feature !== null);
    const hide = useUpgradeStore((s) => s.hide);
    return <LazyPart load={loadUpgradePanel} when={open} props={NO_PROPS} onFail={hide} />;
}
