// @vitest-environment jsdom
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
  act,
} from "@testing-library/react";
import App from "./App";
const mocks = vi.hoisted(() => ({
  save: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("./storage", () => ({
  loadCollection: async () => ({
    collection: { version: 1, caught: [], updatedAt: "2026-09-05T00:00:00Z" },
  }),
  saveCollection: mocks.save,
  exportCollection: vi.fn(),
}));
beforeEach(() => {
  mocks.save.mockClear();
  // The introduction is first-run only; these tests are about everything else.
  localStorage.setItem("pokemon-tracker.intro.v1", "1");
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
async function start() {
  render(<App />);
  await waitFor(() =>
    expect(
      screen
        .getByRole("button", { name: "Bulbasaur, #0001, not caught" })
        .hasAttribute("disabled"),
    ).toBe(false),
  );
}
it("a real single click saves caught state and undo restores it", async () => {
  await start();
  fireEvent.click(
    screen.getByRole("button", { name: "Bulbasaur, #0001, not caught" }),
    { detail: 1 },
  );
  await waitFor(() => expect(mocks.save).toHaveBeenCalled());
  expect(mocks.save.mock.calls.at(-1)?.[0].caught).toEqual([1]);
  fireEvent.click(screen.getByRole("button", { name: "Undo last change" }));
  await waitFor(() =>
    expect(mocks.save.mock.calls.at(-1)?.[0].caught).toEqual([]),
  );
});
it("a second press unmarks rather than opening details", async () => {
  await start();
  const tile = () => screen.getByRole("button", { name: /^Raichu, #0026/ });
  fireEvent.click(tile(), { detail: 1 });
  await waitFor(() =>
    expect(mocks.save.mock.calls.at(-1)?.[0].caught).toEqual([26]),
  );
  fireEvent.click(tile(), { detail: 2 });
  await waitFor(() =>
    expect(mocks.save.mock.calls.at(-1)?.[0].caught).toEqual([]),
  );
  expect(screen.queryByRole("dialog")).toBeNull();
});
it("ctrl-clicking opens details without marking caught", async () => {
  await start();
  const tile = screen.getByRole("button", {
    name: "Raichu, #0026, not caught",
  });
  fireEvent.click(tile, { detail: 1, ctrlKey: true });
  expect(
    screen.getByRole("dialog", { name: "#0026 · Pokémon details" }),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Alolan" }));
  expect(screen.getByText("Surge Surfer")).toBeTruthy();
  expect(mocks.save).not.toHaveBeenCalled();
});
it("search preserves dex box assignment and moves selection to a match", async () => {
  await start();
  fireEvent.change(screen.getByRole("textbox", { name: "Search Pokémon" }), {
    target: { value: "1025" },
  });
  expect(
    screen.getByRole("heading", { name: "Box 35 1021–1050" }),
  ).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Pecharunt, #1025, not caught" }),
  ).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: "Bulbasaur, #0001, not caught" }),
  ).toBeNull();
  expect(screen.getByRole("heading", { name: "Pecharunt" })).toBeTruthy();
});
it("generation filtering retains boundary placeholders", async () => {
  await start();
  fireEvent.change(screen.getByRole("combobox", { name: "Generation" }), {
    target: { value: "9" },
  });
  expect(screen.getByRole("heading", { name: "Box 31 901–930" })).toBeTruthy();
  expect(document.querySelectorAll(".empty-slot")).toHaveLength(5);
  expect(document.querySelectorAll(".pokemon-tile")).toHaveLength(25);
});
it("keyboard Enter opens without toggling and Space toggles once", async () => {
  await start();
  const tile = screen.getByRole("button", {
    name: "Bulbasaur, #0001, not caught",
  });
  fireEvent.keyDown(tile, { key: "Enter" });
  expect(screen.getByRole("dialog")).toBeTruthy();
  expect(mocks.save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
  fireEvent.keyDown(tile, { key: " " });
  await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(1));
});
it("shows the introduction on a first visit and remembers it was dismissed", async () => {
  localStorage.removeItem("pokemon-tracker.intro.v1");
  await start();
  const intro = screen.getByRole("dialog", { name: "Welcome to Dexkeeper" });
  expect(intro).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Start collecting" }));
  expect(
    screen.queryByRole("dialog", { name: "Welcome to Dexkeeper" }),
  ).toBeNull();

  cleanup();
  await start();
  expect(
    screen.queryByRole("dialog", { name: "Welcome to Dexkeeper" }),
  ).toBeNull();
});
it("the footer states that the tracker is unofficial", async () => {
  await start();
  expect(
    screen.getByText(/not affiliated with, endorsed by or associated with/i),
  ).toBeTruthy();
});
