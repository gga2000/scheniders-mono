"use client";

// job_picker's browser code, loaded only on a page that shows it.
import dynamic from "next/dynamic";

export const JobPickerClient = dynamic(() => import("./job_picker.client").then((m) => m.JobPickerClient));
