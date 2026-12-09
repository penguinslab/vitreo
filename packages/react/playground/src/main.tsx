import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import "@penguinslab/vitreo/react/styles.css";
import "./playground.css";
import {
  AiMark,
  Alert,
  Button,
  Card,
  ClockRange,
  ConfirmSheet,
  DateField,
  DatePicker,
  EmptyNote,
  EmptyState,
  GlassProvider,
  GlassSlider,
  GlassStage,
  GrabSheet,
  GroupFailed,
  GroupNote,
  GroupSkeleton,
  GroupSkeletonRows,
  HoldButton,
  Input,
  ListRow,
  LoadGate,
  MenuButton,
  Modal,
  NumberStepper,
  ReadBlock,
  ReadFailure,
  ReadInline,
  SectionHead,
  SectionLink,
  Segmented,
  Select,
  SkeletonBar,
  SkeletonRows,
  SkeletonShape,
  Stat,
  Stepper,
  Tag,
  ThinkingTrace,
  TickScrubber,
  Toggle,
  ToggleRow,
  useGlass,
  type TraceStep,
} from "@penguinslab/vitreo/react";

const params = new URLSearchParams(location.search);
const OPEN = params.get("open");

const TRACE: TraceStep[] = [
  { id: "a", label: "Read the request", state: "done" },
  { id: "b", label: "Search notes", detail: "12 hits", state: "done" },
  { id: "c", label: "Draft the answer", state: "active" },
];

function Settings() {
  const { settings, update, supported, lens } = useGlass();
  return (
    <Card className="pg-card">
      <SectionHead title="Glass settings" sub={supported ? (lens ? "refraction on" : "refraction off") : "CSS fallback"} as="h3" />
      <div className="pg-label">Blur</div>
      <GlassSlider value={settings.blur} min={0} max={24} step={1} onChange={(v) => update("blur", v)} ariaLabel="Blur" ariaValueText={`${settings.blur}px`} />
      <ToggleRow title="Light under the finger" checked={settings.light === "on"} onChange={(v) => update("light", v ? "on" : "off")} />
      <ToggleRow title="Background wash" checked={settings.wash === "on"} onChange={(v) => update("wash", v ? "on" : "off")} />
    </Card>
  );
}

function App() {
  const [seg, setSeg] = useState<"day" | "week" | "month">("week");
  const [on, setOn] = useState(true);
  const [choice, setChoice] = useState<"a" | "b" | "">("a");
  const [date, setDate] = useState("2026-03-14");
  const [volume, setVolume] = useState(60);
  const [water, setWater] = useState(1500);
  const [modal, setModal] = useState(OPEN === "modal");
  const [sheet, setSheet] = useState(OPEN === "sheet");
  const [confirm, setConfirm] = useState(OPEN === "confirm");
  const [picker, setPicker] = useState(OPEN === "datepicker");
  const [day, setDay] = useState(0);
  const [log, setLog] = useState("—");

  return (
    <div className="pg-frame glass-wash">
      <GlassStage className="pg-scroll">
        <div className="pg-main">
          <header>
            <h1 className="pg-title">vitreo</h1>
            <p className="pg-sub">Every component, mounted from the built package.</p>
          </header>

          <div className="pg-photo" aria-hidden />

          <div className="pg-grid">
            <Settings />

            <Card className="pg-card">
              <SectionHead title="Buttons" as="h3" action={<SectionLink label="All" onClick={() => setLog("link")} />} />
              <div className="pg-row">
                <Button variant="primary" onClick={() => setModal(true)}>Open modal</Button>
                <Button onClick={() => setSheet(true)}>Open sheet</Button>
                <Button variant="ghost" onClick={() => setConfirm(true)}>Confirm</Button>
                <Button variant="danger">Danger</Button>
                <Button variant="chip">Chip</Button>
              </div>
              <div className="pg-row">
                <HoldButton variant="danger" hint="Deletes 3 notes. This cannot be undone." onConfirm={() => setLog("held")} onShortPress={setLog}>
                  Delete
                </HoldButton>
                <MenuButton
                  label="More"
                  items={[
                    { group: "Sort" },
                    { label: "Newest", on: true, onSelect: () => setLog("newest") },
                    { label: "Oldest", on: false, onSelect: () => setLog("oldest") },
                    { label: "Delete", danger: true, onSelect: () => setLog("delete") },
                  ]}
                />
              </div>
              <EmptyNote emptyText={`Last action: ${log}`} />
            </Card>

            <Card className="pg-card">
              <SectionHead title="Inputs" as="h3" />
              <Segmented
                label="Range"
                value={seg}
                onChange={setSeg}
                options={[
                  ["day", "Day"],
                  ["week", "Week"],
                  ["month", "Month"],
                ]}
              />
              <div className="pg-row">
                <Toggle checked={on} onChange={setOn} label="Notifications" />
                <Select label="Plan" value={choice} onChange={setChoice} options={[{ value: "a", label: "Basic" }, { value: "b", label: "Pro" }]} />
              </div>
              <Input placeholder="Type here" aria-label="Text" />
              <DateField label="Due" value={date} onChange={setDate} clearable />
              <div style={{ position: "relative" }}>
                <Button size="sm" onClick={() => setPicker((v) => !v)}>Inline DatePicker</Button>
                {picker && <DatePicker selected={date} onSelect={setDate} onClose={() => setPicker(false)} marked={new Set(["2026-03-02", "2026-03-09", "2026-03-14"])} />}
              </div>
            </Card>

            <Card className="pg-card">
              <SectionHead title="Values" as="h3" />
              <NumberStepper
                label="Volume"
                value={`${volume}%`}
                valueNow={volume}
                onStep={(d) => setVolume((v) => Math.min(100, Math.max(0, v + d * 5)))}
                decLabel="Decrease volume"
                incLabel="Increase volume"
              />
              <TickScrubber label="Water" value={water} onChange={setWater} min={0} max={3000} step={100} tickEvery={100} unit=" ml" />
              <Stepper
                label={day === 0 ? "Today" : `${-day} days ago`}
                onPrev={() => setDay((d) => d - 1)}
                onNext={() => setDay((d) => Math.min(0, d + 1))}
                atEnd={day === 0}
                prevLabel="Previous day"
                nextLabel="Next day"
                reset={{ label: "Today", onClick: () => setDay(0), hidden: day === 0 }}
              />
            </Card>

            <Card className="pg-card">
              <SectionHead title="Data" as="h3" />
              <Stat label="Words written" current={6200} goal={8000} />
              <div className="pg-row">
                <ClockRange label="Quiet hours" start={1420} end={410} target={{ start: 1380, end: 390 }} />
              </div>
              <ThinkingTrace steps={TRACE} running />
              <ThinkingTrace steps={TRACE.map((s) => ({ ...s, state: "done" as const }))} running={false} />
            </Card>

            <Card className="pg-card">
              <SectionHead title="Labels and alerts" as="h3" />
              <div className="pg-row">
                <Tag>Neutral</Tag>
                <Tag tone="ai">Auto tag</Tag>
                <Tag tone="accent">Accent</Tag>
                <AiMark />
              </div>
              <Alert kind="danger" message="2 tasks are overdue" />
              <Alert kind="warning" message="No data for 3 days" />
            </Card>
          </div>

          <SectionHead title="List" />
          <div className="ui-group">
            <ListRow title="Inbox" meta="3 unread" trailing="09:41" chevron onClick={() => setLog("row")} />
            <ListRow leading={<span aria-hidden>★</span>} title="Starred" trailing="12" onClick={() => setLog("row 2")} selected />
            <ListRow title="Archive" meta="Older than 30 days" />
            <GroupNote>No more items</GroupNote>
            <GroupSkeletonRows count={1} />
            <GroupFailed what="older items" onRetry={() => new Promise((r) => setTimeout(r, 400))} />
          </div>
          <GroupSkeleton count={2} />

          <div className="pg-grid">
            <Card className="pg-card">
              <SectionHead title="Read states" as="h3" />
              <ReadBlock loading={false} error={false} empty noun="notes" surface="card">
                <p>never</p>
              </ReadBlock>
              <ReadFailure message="Couldn't load notes." detail="Your data is safe." onRetry={() => undefined} surface="card" />
              <ReadInline loading={false} error noun="the count" onRetry={() => undefined} surface="card">
                <span>12</span>
              </ReadInline>
              <ReadInline loading error={false} noun="the count" loadingText="—">
                <span>12</span>
              </ReadInline>
            </Card>
            <Card className="pg-card">
              <SectionHead title="Loading" as="h3" />
              <LoadGate loading error={false} failed={null} skeleton={<SkeletonRows count={2} rowClassName="h-14" onSurface />}>
                <p>never</p>
              </LoadGate>
              <SkeletonShape>
                <SkeletonBar className="h-6 w-1/2" />
              </SkeletonShape>
              <EmptyState icon="☁︎" label="Nothing here yet" />
            </Card>
          </div>

          <div className="pg-float glass">
            <Button variant="ghost" size="sm" onClick={() => setSheet(true)}>Sheet</Button>
            <Button variant="primary" size="sm" onClick={() => setModal(true)}>Modal</Button>
          </div>
        </div>
      </GlassStage>

      {modal && (
        <Modal onClose={() => setModal(false)} dialog={{ label: "Example modal" }}>
          <div className="pg-sheet-body">
            <SectionHead title="Modal" />
            <p>A glass modal. Press Esc or the backdrop to close.</p>
            <Button variant="primary" onClick={() => setModal(false)}>Done</Button>
          </div>
        </Modal>
      )}
      {sheet && (
        <GrabSheet onClose={() => setSheet(false)} title="Grab sheet" label="Example sheet">
          {(close) => (
            <div className="pg-sheet-body">
              <p>Drag the handle down to dismiss.</p>
              <ToggleRow title="Option" checked={on} onChange={setOn} />
              <Button onClick={close}>Close</Button>
            </div>
          )}
        </GrabSheet>
      )}
      {confirm && (
        <ConfirmSheet
          title="Delete 3 notes?"
          message="This cannot be undone."
          confirmLabel="Delete"
          onConfirm={() => setConfirm(false)}
          onCancel={() => setConfirm(false)}
        />
      )}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <GlassProvider>
      <App />
    </GlassProvider>
  </StrictMode>,
);
