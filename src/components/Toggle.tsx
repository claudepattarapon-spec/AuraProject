type ToggleProps = {
  checked: boolean;
  onChange: () => void;
  label: string;
};

export default function Toggle({ checked, onChange, label }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="toggle"
      data-checked={checked}
      onClick={onChange}
    />
  );
}
