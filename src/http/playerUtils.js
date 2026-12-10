import apiClient from "./apiClient";

export const modifyParameter = async (playerId, param, value) => {
  try {
    const response = await apiClient.post(`/api/player/update`, {
      id: playerId,
      param: param,
      value: value
    });
    return response.status === 200 ? response.data : false;
  } catch (error) {
    console.error("Error updating player parameter:", error);
    return false;
  }
};
