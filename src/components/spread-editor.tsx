"use client";

import { useCallback, useRef, useState } from "react";
import { Link, useBlocker, useNavigate } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { LayoutBoard } from "@/components/layout-board";
import { Button, SaveButton } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { newCustomSpread, renumber, useSpreads } from "@/lib/spreads/store";
import { editorAddPoint, editorNumber } from "@/lib/spreads/layout-first";
import { readWriteFailure } from "@/lib/storage-notice";
import type { QuarterTurn, SpreadDefinition, SpreadPosition } from "@/lib/spreads/engine";

const TURNS: QuarterTurn[] = [0, 90, 180, 270];

export function SpreadEditor({ spreadId }: { spreadId: string }) {
  const layoutFirst = spreadId === "new";
  const navigate = useNavigate();
  const source = useSpreads((s) => (layoutFirst ? null : s.effective(spreadId)));
  const saveSpread = useSpreads((s) => s.saveSpread);
  const [draft, setDraft] = useState<SpreadDefinition | null>(() => (layoutFirst ? newCustomSpread() : source ? structuredClone(source) : null));
  const [selected, setSelected] = useState(draft?.positions[0]?.id ?? "");
  const [seenId, setSeenId] = useState(spreadId);
  const [dirty, setDirty] = useState(false);
  const [saveNote, setSaveNote] = useState<"idle" | "saved" | "failed" | "quota">("idle");
  const saveLock = useRef(false);
  const past = useRef<SpreadDefinition[]>([]);
  const future = useRef<SpreadDefinition[]>([]);
  const dirtyRef = useRef(false);
  dirtyRef.current = dirty;
  const shouldBlockFn = useCallback(() => dirtyRef.current, []);
  const blockUnload = useCallback(() => dirtyRef.current, []);
  const blocker = useBlocker({
    shouldBlockFn,
    withResolver: true,
    enableBeforeUnload: blockUnload,
    disabled: !dirty,
  });
  if (spreadId !== seenId) {
    const next = spreadId === "new" ? newCustomSpread() : source ? structuredClone(source) : null;
    setSeenId(spreadId);
    setDraft(next);
    setSelected(next?.positions[0]?.id ?? "");
    setDirty(false);
    dirtyRef.current = false;
    past.current = [];
    future.current = [];
    setSaveNote("idle");
  }
  if (!draft) {
    return (
      <AppShell>
        <p className="mt-8 text-sm text-muted">That spread is not here.</p>
      </AppShell>
    );
  }
  const change = (next: SpreadDefinition) => {
    past.current = [...past.current.slice(-30), draft];
    future.current = [];
    setDraft(next);
    setDirty(true);
    setSaveNote((note) => (note === "saved" ? "idle" : note));
  };
  const selectedPosition = draft.positions.find((item) => item.id === selected) ?? draft.positions[0];
  const patchPosition = (id: string, patch: Partial<SpreadPosition>) => {
    change({ ...draft, positions: draft.positions.map((item) => (item.id === id ? { ...item, ...patch } : item)) });
  };
  const fields = (
    <div className="mt-4 grid gap-3">
      <Label htmlFor="spread-name">Name</Label>
      <Input id="spread-name" value={draft.name} maxLength={80} onChange={(event) => change({ ...draft, name: event.target.value })} />
      <Label htmlFor="spread-description">Description</Label>
      <Textarea id="spread-description" value={draft.description} onChange={(event) => change({ ...draft, description: event.target.value })} />
      <Label htmlFor="spread-question">Opening question</Label>
      <Input id="spread-question" value={draft.openingQuestion} onChange={(event) => change({ ...draft, openingQuestion: event.target.value })} />
    </div>
  );
  return (
    <AppShell>
      <div className="flex items-center justify-between gap-3">
        <Button asChild variant="ghost">{layoutFirst ? <Link to="/deck/spreads">Cancel</Link> : <Link to="/deck/spreads/$spreadId" params={{ spreadId }}>Cancel</Link>}</Button>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" disabled={!past.current.length} onClick={() => {
            const prev = past.current.pop();
            if (!prev) return;
            future.current.push(draft);
            setDraft(prev);
            setSaveNote((note) => (note === "saved" ? "idle" : note));
          }}>Undo</Button>
          <Button type="button" variant="secondary" disabled={!future.current.length} onClick={() => {
            const next = future.current.pop();
            if (!next) return;
            past.current.push(draft);
            setDraft(next);
            setSaveNote((note) => (note === "saved" ? "idle" : note));
          }}>Redo</Button>
          <SaveButton dirty={dirty} onClick={() => {
            if (saveLock.current) return;
            saveLock.current = true;
            try {
              const positions = renumber(draft.positions);
              const body = { ...draft, positions };
              if (body.categoryId !== "my-spreads") {
                saveSpread(body);
                setDirty(false);
                dirtyRef.current = false;
                return;
              }
              let result: { status: "saved"; spread: SpreadDefinition } | { status: "failed"; error: unknown };
              try {
                result = useSpreads.getState().saveCustom(body);
              } catch (error) {
                setSaveNote(readWriteFailure(error) === "quota" ? "quota" : "failed");
                return;
              }
              if (result.status !== "saved") {
                setSaveNote(readWriteFailure(result.error) === "quota" ? "quota" : "failed");
                return;
              }
              setDraft(structuredClone(result.spread));
              setDirty(false);
              dirtyRef.current = false;
              setSaveNote("saved");
              if (layoutFirst) void navigate({ to: "/deck/spreads/$spreadId/edit", params: { spreadId: result.spread.id }, replace: true });
            } finally {
              saveLock.current = false;
            }
          }}>Save</SaveButton>
        </div>
      </div>
      {saveNote === "saved" ? <p className="mt-3 text-sm text-subtle">Saved on this device.</p> : null}
      {saveNote === "failed" || saveNote === "quota" ? (
        <p className="mt-3 text-sm text-subtle">
          {saveNote === "quota"
            ? "Not saved on this device. This browser refused the write and reported that storage is full. These edits are still here. Use Save to try again."
            : "Not saved on this device. These edits are still here. Use Save to try again."}
        </p>
      ) : null}
      {layoutFirst ? <p className="mt-4 text-sm text-subtle">Place the positions first. Name the spread when the layout is where you want it. Cancel leaves saved spreads unchanged.</p> : null}
      {layoutFirst ? null : fields}
      <LayoutBoard
        positions={draft.positions}
        selectedId={selectedPosition?.id ?? ""}
        onSelect={setSelected}
        onMove={(id, x, y) => patchPosition(id, { x: editorNumber(layoutFirst, x), y: editorNumber(layoutFirst, y) })}
      />
      <p className="mt-2 text-xs text-subtle">Tap a position, then tap the board to place it, or use the move buttons and arrow keys. On the reading table the layout opens to the edges, and every card keeps one scale. The face-down stack can be dragged.</p>
      {layoutFirst ? fields : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" variant="secondary" onClick={() => {
          const spot = editorAddPoint(layoutFirst, draft.positions.length);
          const position = {
            ...draft.positions[0],
            id: crypto.randomUUID(),
            name: `Position ${draft.positions.length + 1}`,
            order: draft.positions.length + 1,
            x: spot.x,
            y: spot.y,
          };
          change({ ...draft, positions: renumber([...draft.positions, position]) });
          setSelected(position.id);
        }}>Add position</Button>
        <Button type="button" variant="secondary" disabled={draft.positions.length < 2} onClick={() => {
          const positions = renumber(draft.positions.filter((item) => item.id !== selectedPosition?.id));
          change({ ...draft, positions });
          setSelected(positions[0]?.id ?? "");
        }}>Remove position</Button>
      </div>
      {selectedPosition ? (
        <div className="mt-4 grid gap-3 rounded-xl bg-surface p-4">
          <p className="text-sm">Position {selectedPosition.order}</p>
          <Label htmlFor="pos-name">Name</Label>
          <Input id="pos-name" value={selectedPosition.name} onChange={(event) => patchPosition(selectedPosition.id, { name: event.target.value })} />
          <Label htmlFor="pos-question">Question</Label>
          <Textarea id="pos-question" value={selectedPosition.question} onChange={(event) => patchPosition(selectedPosition.id, { question: event.target.value })} />
          <Label htmlFor="pos-meaning">How the card's meaning applies</Label>
          <Textarea id="pos-meaning" value={selectedPosition.meaningApplication} onChange={(event) => patchPosition(selectedPosition.id, { meaningApplication: event.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="pos-x">X</Label>
              <Input id="pos-x" type="number" min={layoutFirst ? 0.08 : 0} max={layoutFirst ? 0.92 : 1} step={0.01} value={selectedPosition.x} onChange={(event) => patchPosition(selectedPosition.id, { x: editorNumber(layoutFirst, Number(event.target.value)) })} />
            </div>
            <div>
              <Label htmlFor="pos-y">Y</Label>
              <Input id="pos-y" type="number" min={layoutFirst ? 0.08 : 0} max={layoutFirst ? 0.92 : 1} step={0.01} value={selectedPosition.y} onChange={(event) => patchPosition(selectedPosition.id, { y: editorNumber(layoutFirst, Number(event.target.value)) })} />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {TURNS.map((turn) => (
              <Button key={turn} type="button" variant={selectedPosition.rotationDeg === turn ? "default" : "secondary"} onClick={() => patchPosition(selectedPosition.id, { rotationDeg: turn })}>{turn}°</Button>
            ))}
            <Button type="button" variant="secondary" onClick={() => {
              const index = draft.positions.findIndex((item) => item.id === selectedPosition.id);
              if (index <= 0) return;
              const positions = [...draft.positions];
              const [item] = positions.splice(index, 1);
              positions.splice(index - 1, 0, item);
              change({ ...draft, positions: renumber(positions) });
            }}>Earlier</Button>
            <Button type="button" variant="secondary" onClick={() => {
              const index = draft.positions.findIndex((item) => item.id === selectedPosition.id);
              if (index < 0 || index >= draft.positions.length - 1) return;
              const positions = [...draft.positions];
              const [item] = positions.splice(index, 1);
              positions.splice(index + 1, 0, item);
              change({ ...draft, positions: renumber(positions) });
            }}>Later</Button>
          </div>
          <Label htmlFor="pos-note">Note for {selectedPosition.rotationDeg}°</Label>
          <Textarea
            id="pos-note"
            value={selectedPosition.angleNotes[String(selectedPosition.rotationDeg) as "0" | "90" | "180" | "270"]}
            onChange={(event) => patchPosition(selectedPosition.id, { angleNotes: { ...selectedPosition.angleNotes, [String(selectedPosition.rotationDeg)]: event.target.value } })}
          />
        </div>
      ) : null}
      {blocker.status === "blocked" ? (
        <div className="mt-4 rounded-xl bg-surface p-4 text-sm">
          <p>Save these spread edits before leaving?</p>
          <div className="mt-3 flex gap-2">
            <Button type="button" variant="ghost" onClick={() => blocker.proceed?.()}>Discard</Button>
            <Button type="button" onClick={() => blocker.reset?.()}>Stay</Button>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}
