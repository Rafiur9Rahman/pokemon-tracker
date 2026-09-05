// @vitest-environment jsdom
import { it, expect, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import GameBadges from "./GameBadges";
import catalogue from "./data/catalogue.json";
afterEach(cleanup);
it("changes the badge and open notes when the selected form changes", () => {
  const s = catalogue[25];
  const { rerender } = render(<GameBadges species={26} form={s.forms[0]} />);
  fireEvent.click(
    screen.getByRole("button", {
      name: "Brilliant Diamond / Shining Pearl: Supported",
    }),
  );
  expect(screen.getByText("Supported · usable in this game")).toBeTruthy();
  rerender(<GameBadges species={26} form={s.forms[1]} />);
  expect(
    screen.getByRole("button", {
      name: "Brilliant Diamond / Shining Pearl: Not supported",
    }),
  ).toBeTruthy();
  expect(
    screen.getByText(/Trading or HOME cannot add an unsupported form/),
  ).toBeTruthy();
  expect(screen.queryByText("Supported · usable in this game")).toBeNull();
});
it("shows source evidence and DLC context on a supported badge", () => {
  const s = catalogue[0];
  render(<GameBadges species={1} form={s.forms[0]} />);
  fireEvent.click(
    screen.getByRole("button", { name: "Scarlet / Violet: Supported" }),
  );
  expect(screen.getByText("DLC Pokédex")).toBeTruthy();
  expect(screen.getByText("Data & sources")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close game details" }));
  expect(screen.queryByText("DLC Pokédex")).toBeNull();
});
