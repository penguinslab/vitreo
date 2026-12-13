// Providers
export { GlassProvider, useGlass, useLens, usePressLens, useLongPress, lightHandlers, LONG_PRESS_MS } from "./providers/GlassProvider";
export type { GlassContextValue } from "./providers/GlassProvider";
export { default as GlassStage } from "./providers/GlassStage";
export type { GlassStageProps } from "./providers/GlassStage";
export { default as Float, InStageProvider } from "./providers/Float";
export { useExitGhost } from "./providers/useExitGhost";
export { TextProvider, useText, enText, jaText } from "./providers/text";
export type { VitreoText } from "./providers/text";
export { registerLens, unregisterLens, useCanvasApi } from "./providers/lens-registry";

// Components
export { Button, buttonClasses } from "./components/Button";
export type { ButtonProps, ButtonVariant, ButtonSize } from "./components/Button";
export { Input, INPUT_CLASS, FIELD_BUTTON_CLASS } from "./components/Input";
export { Toggle, ToggleRow } from "./components/Toggle";
export { GlassSlider } from "./components/GlassSlider";
export { Segmented } from "./components/Segmented";
export { MenuButton } from "./components/MenuButton";
export type { MenuItem } from "./components/MenuButton";
export { Select } from "./components/Select";
export type { SelectOption } from "./components/Select";
export { Modal, SHEET_SURFACE } from "./components/Modal";
export type { ModalProps, ModalVariant, ModalDialog, ModalDataAttributes, DiscardCopy } from "./components/Modal";
export { GrabSheet } from "./components/GrabSheet";
export { ConfirmSheet } from "./components/ConfirmSheet";
export type { ConfirmSheetProps } from "./components/ConfirmSheet";
export { useDraggableSheet } from "./components/useDraggableSheet";
export { HoldButton, HOLD_MS } from "./components/HoldButton";
export { ListRow } from "./components/ListRow";
export type { ListRowProps } from "./components/ListRow";
export { SectionHead, SectionLink } from "./components/SectionHead";
export { GroupNote, GroupSkeleton, GroupSkeletonRows, GroupFailed } from "./components/GroupParts";
export { Card } from "./components/Card";
export type { CardProps, CardElevation } from "./components/Card";
export { Tag } from "./components/Tag";
export type { TagProps, TagTone } from "./components/Tag";
export { AiMark } from "./components/AiMark";
export { Alert } from "./components/Alert";
export type { AlertProps, AlertKind } from "./components/Alert";
export { EmptyState } from "./components/EmptyState";
export type { EmptyStateProps } from "./components/EmptyState";
export { SkeletonRows, SkeletonShape, SkeletonBar, LoadGate } from "./components/Skeleton";
export type { LoadGateProps } from "./components/Skeleton";
export { ReadBlock, ReadInline, ReadFailure, EmptyNote, readFailedMessage, useRetry } from "./components/ReadState";
export type { ReadSurface, ReadStatus } from "./components/ReadState";
export { NumberStepper, repeatInterval, dragSteps, HOLD_DELAY_MS, DRAG_PX_PER_STEP } from "./components/NumberStepper";
export type { NumberStepperProps } from "./components/NumberStepper";
export { Stepper } from "./components/Stepper";
export type { StepperReset } from "./components/Stepper";
export { DatePicker, todayLocal } from "./components/DatePicker";
export type { DatePickerProps, DatePickerLabels } from "./components/DatePicker";
export { DateField, formatFieldDate } from "./components/DateField";
export { TickScrubber, valueAt, diffLabel } from "./components/TickScrubber";
export type { TickScrubberProps } from "./components/TickScrubber";
export { ClockRange, arcPath, minutesOf, durationLabel } from "./components/ClockRange";
export type { ClockRangeProps } from "./components/ClockRange";
export { ThinkingTrace, useTrace, foldedSummary } from "./components/ThinkingTrace";
export type { TraceState, TraceStep } from "./components/ThinkingTrace";
export { Stat, formatStat } from "./components/Stat";
export type { StatProps } from "./components/Stat";

// Class helpers
export { FOCUS_RING } from "./lib/focus-ring";
export { SEL_ON, SEL_OFF, SEL_PRESSED, SEL_EXPANDED, SEL_PRESSED_FORCE } from "./lib/selected";
export { offscreenRow } from "./lib/offscreen";

// Engine (also available as "@penguinslab/vitreo/react/engine")
export * from "./engine";

/** Every component this package ships, for docs and playgrounds. */
export const COMPONENTS = [
  "Button",
  "Input",
  "Toggle",
  "ToggleRow",
  "GlassSlider",
  "Segmented",
  "MenuButton",
  "Select",
  "Modal",
  "GrabSheet",
  "ConfirmSheet",
  "HoldButton",
  "ListRow",
  "SectionHead",
  "SectionLink",
  "GroupNote",
  "GroupSkeleton",
  "GroupSkeletonRows",
  "GroupFailed",
  "Card",
  "Tag",
  "AiMark",
  "Alert",
  "EmptyState",
  "SkeletonRows",
  "SkeletonShape",
  "SkeletonBar",
  "LoadGate",
  "ReadBlock",
  "ReadInline",
  "ReadFailure",
  "EmptyNote",
  "NumberStepper",
  "Stepper",
  "DatePicker",
  "DateField",
  "TickScrubber",
  "ClockRange",
  "ThinkingTrace",
  "Stat",
] as const;
