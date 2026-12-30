// Match the game's attribute steps. Agility starts with a two-point step.
export function attributeModifier(value, agility = false) {
  const direction = value < 10 ? -1 : 1;
  let distance = Math.abs(value - 10);
  let step = agility ? 2 : 1;
  let modifier = 0;
  while (distance >= step) {
    distance -= step;
    step += 1;
    modifier += direction;
  }
  return direction < 0 && distance > 0 ? modifier - 1 : modifier;
}

export function formatAttributeModifier(value, agility = false) {
  const modifier = attributeModifier(value, agility);
  return modifier < 0 ? String(modifier) : `+${modifier}`;
}
