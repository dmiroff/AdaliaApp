import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import apiClient, { CommitUpgrades } from "../http/apiClient";
import UpgradeTab from "./UpgradeTab";

jest.mock("../http/apiClient", () => ({
  __esModule: true,
  default: { get: jest.fn() },
  CommitUpgrades: jest.fn(),
}));
jest.mock("../http/birzha", () => ({ fetchBirzhaRate: async () => ({}) }));

const outbreak = "Контролируемая вспышка";
const diagnosis = "Уверенная диагностика";
const doctor = {
  id: 1,
  Character_class: "Чумной доктор",
  Race: "Человек",
  talents: [],
  inactive_talents: [],
  available_signs: ["sign_death", "sign_distant"],
  free_talent_points: 3,
};
const talent = {
  requirements: { Character_class: ["Чумной доктор"] },
  take_times: 1,
  effects: "Описание таланта.",
};
const catalogue = {
  talents: { [outbreak]: talent, [diagnosis]: talent },
  learnable_signs: [],
};

function Training() {
  const [player, setPlayer] = useState(doctor);
  return <UpgradeTab playerData={player} setPlayerData={setPlayer} canUpgrade />;
}

beforeEach(() => jest.clearAllMocks());

test("class talents from the API can be selected and learned in the app", async () => {
  apiClient.get.mockResolvedValueOnce({ data: catalogue });
  apiClient.get.mockResolvedValueOnce({ data: { ...catalogue, talents: {} } });
  CommitUpgrades.mockResolvedValue({ status: 200, data: { ...doctor, talents: [outbreak, diagnosis], free_talent_points: 1 } });
  render(<Training />);
  fireEvent.click(screen.getByRole("button", { name: "Таланты" }));
  fireEvent.click(await screen.findByRole("button", { name: outbreak }));
  expect(screen.getByText(talent.effects)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Добавить" }));
  expect(screen.queryByRole("button", { name: outbreak })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: diagnosis }));
  fireEvent.click(screen.getByRole("button", { name: "Добавить" }));
  fireEvent.click(screen.getByRole("button", { name: "Применить" }));
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Применить" }));
  expect(await screen.findByText("Улучшения успешно применены!")).toBeInTheDocument();
  expect(CommitUpgrades).toHaveBeenCalledWith({
    attributes: [], skills: [], talents: [{ talent: outbreak }, { talent: diagnosis }],
  });
  expect(screen.getByText(/Очки талантов: 1$/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Таланты" }));
  expect(await screen.findByText("Нет доступных талантов.")).toBeInTheDocument();
});

test("the catalogue can be retried after a network error", async () => {
  apiClient.get.mockRejectedValueOnce(new Error("network"));
  apiClient.get.mockResolvedValueOnce({ data: catalogue });
  render(<Training />);
  fireEvent.click(screen.getByRole("button", { name: "Таланты" }));
  fireEvent.click(await screen.findByRole("button", { name: "Повторить" }));
  expect(await screen.findByRole("button", { name: outbreak })).toBeVisible();
});

test("the legacy list is usable during an app update before the API update", async () => {
  apiClient.get.mockRejectedValueOnce({ response: { status: 404, data: { detail: "Not Found" } } });
  render(<UpgradeTab playerData={{ ...doctor, Character_class: "Воин", wisdom: 12 }} setPlayerData={jest.fn()} canUpgrade />);
  fireEvent.click(screen.getByRole("button", { name: "Таланты" }));
  expect(await screen.findByRole("button", { name: "Хорошая память" })).toBeVisible();
});
