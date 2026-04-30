function Meter({ label, value }) {
  return (
    <div className="meter">
      <div>
        <span>{label}</span>
        <strong>{value}/5</strong>
      </div>
      <progress max="5" value={value} aria-label={`${label}: ${value} out of 5`} />
    </div>
  );
}

export default Meter;
