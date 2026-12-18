import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import apiClient from "../http/apiClient";
import PlayerSettings from "./PlayerSettings";

jest.mock("../http/apiClient", () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
}));

test("saves the ability button style and displays the saved choice on return", async () => {
  const saved = { data: { status: 200, data: { ability_button_style: "names" } } };
  apiClient.get.mockResolvedValueOnce({ data: { status: 200, data: {} } }).mockResolvedValueOnce(saved);
  apiClient.post.mockResolvedValueOnce(saved);

  const firstView = render(<PlayerSettings />);
  const select = await screen.findByRole("combobox", { name: "Кнопки боевых умений" });
  expect(select.value).toBe("numbers");

  fireEvent.change(select, { target: { value: "names" } });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить настройки" }));
  await waitFor(() => {
    expect(apiClient.post).toHaveBeenCalledWith(
      "/player/settings",
      { ability_button_style: "names" },
    );
  });
  expect(apiClient.post.mock.calls[0][1]).not.toHaveProperty("show_item_images");
  await screen.findByText("Настройки успешно сохранены!");

  firstView.unmount();
  render(<PlayerSettings />);
  expect((await screen.findByRole("combobox", { name: "Кнопки боевых умений" })).value).toBe("names");
});

test("saving one field applies other settings from the server instead of overwriting them", async () => {
  apiClient.post.mockClear();
  apiClient.get.mockResolvedValueOnce({ data: { data: { log_type: "detailed", ability_button_style: "numbers" } } });
  apiClient.post.mockResolvedValueOnce({ data: { data: { log_type: "compact", ability_button_style: "names" } } });

  render(<PlayerSettings />);
  const log = await screen.findByRole("combobox", { name: "Тип лога:" });
  fireEvent.change(log, { target: { value: "compact" } });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить настройки" }));

  await screen.findByText("Настройки успешно сохранены!");
  expect(apiClient.post).toHaveBeenCalledWith("/player/settings", { log_type: "compact" });
  expect(screen.getByRole("combobox", { name: "Кнопки боевых умений" }).value).toBe("names");
});

test("experience format is saved independently and can be changed back", async () => {
  apiClient.post.mockClear();
  const numbers = { data: { data: { user_id: 17, experience_display_mode: "numbers" } } };
  const percent = { data: { data: { user_id: 17, experience_display_mode: "percent" } } };
  apiClient.get.mockResolvedValueOnce(numbers).mockResolvedValueOnce(percent);
  apiClient.post.mockResolvedValueOnce(percent).mockResolvedValueOnce(numbers);
  const onSaved = jest.fn();

  const firstView = render(<PlayerSettings onSaved={onSaved} />);
  const select = await screen.findByRole("combobox", { name: "Отображение опыта" });
  expect(select.value).toBe("numbers");
  fireEvent.change(select, { target: { value: "percent" } });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить настройки" }));
  await screen.findByText("Настройки успешно сохранены!");
  expect(apiClient.post).toHaveBeenLastCalledWith("/player/settings", { experience_display_mode: "percent" });
  expect(onSaved).toHaveBeenLastCalledWith(percent.data.data);

  firstView.unmount();
  render(<PlayerSettings onSaved={onSaved} />);
  const saved = await screen.findByRole("combobox", { name: "Отображение опыта" });
  expect(saved.value).toBe("percent");
  fireEvent.change(saved, { target: { value: "numbers" } });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить настройки" }));
  await screen.findByText("Настройки успешно сохранены!");
  expect(apiClient.post).toHaveBeenLastCalledWith("/player/settings", { experience_display_mode: "numbers" });
  expect(onSaved).toHaveBeenLastCalledWith(numbers.data.data);
});

test("experience setting reports a save error if the server does not confirm it", async () => {
  apiClient.get.mockResolvedValueOnce({ data: { data: { experience_display_mode: "numbers" } } });
  apiClient.post.mockResolvedValueOnce({ data: { data: {} } });
  const onSaved = jest.fn();
  render(<PlayerSettings onSaved={onSaved} />);
  const select = await screen.findByRole("combobox", { name: "Отображение опыта" });
  fireEvent.change(select, { target: { value: "percent" } });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить настройки" }));
  await screen.findByText("Сервер не подтвердил формат опыта.");
  expect(onSaved).not.toHaveBeenCalled();
});

test.each([undefined, null, "invalid"])("does not offer an unsupported experience mode (%s), and saves other settings", async (mode) => {
  apiClient.get.mockResolvedValueOnce({ data: { data: { ability_button_style: "numbers", experience_display_mode: mode } } });
  apiClient.post.mockResolvedValueOnce({ data: { data: { ability_button_style: "names", experience_display_mode: mode } } });

  render(<PlayerSettings />);
  const style = await screen.findByRole("combobox", { name: "Кнопки боевых умений" });
  expect(screen.queryByRole("combobox", { name: "Отображение опыта" })).not.toBeInTheDocument();
  fireEvent.change(style, { target: { value: "names" } });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить настройки" }));

  await screen.findByText("Настройки успешно сохранены!");
  expect(apiClient.post).toHaveBeenLastCalledWith("/player/settings", { ability_button_style: "names" });
});

test("experience settings become available after the server adds support", async () => {
  apiClient.get.mockResolvedValueOnce({ data: { data: { user_id: 17 } } });
  apiClient.get.mockResolvedValueOnce({ data: { data: { user_id: 17, experience_display_mode: "percent" } } });

  const firstView = render(<PlayerSettings />);
  await screen.findByRole("combobox", { name: "Кнопки боевых умений" });
  expect(screen.queryByRole("combobox", { name: "Отображение опыта" })).not.toBeInTheDocument();
  firstView.unmount();

  render(<PlayerSettings />);
  expect((await screen.findByRole("combobox", { name: "Отображение опыта" })).value).toBe("percent");
});

test("a failed settings load does not imply server support for experience formats", async () => {
  const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
  try {
    apiClient.get.mockRejectedValueOnce(new Error("unavailable"));
    render(<PlayerSettings />);
    await screen.findByRole("combobox", { name: "Кнопки боевых умений" });
    expect(screen.queryByRole("combobox", { name: "Отображение опыта" })).not.toBeInTheDocument();
  } finally {
    consoleError.mockRestore();
  }
});
