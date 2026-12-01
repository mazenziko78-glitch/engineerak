"use client";
import { sampleDrawing } from "@/lib/drawing/sample";
import { StepViewer } from "./StepViewer";

/** Live mini viewer for the home page: the sample drawing, all steps, no sign-in. */
export function HomeViewer() {
  return <StepViewer drawing={sampleDrawing} compact limitGuests={false} />;
}
