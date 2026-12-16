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
