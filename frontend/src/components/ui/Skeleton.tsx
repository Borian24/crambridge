export function PageSkeleton() {
  return (
    <div className="cb-container" style={{ paddingBlock: '32px' }} aria-busy="true">
      <div className="cb-skeleton" style={{ height: '32px', width: '240px', marginBottom: '16px' }} />
      <div className="cb-skeleton" style={{ height: '18px', width: '60%', marginBottom: '28px' }} />
      <div style={{ display: 'grid', gap: '16px', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
        <div className="cb-skeleton" style={{ height: '160px' }} />
        <div className="cb-skeleton" style={{ height: '160px' }} />
        <div className="cb-skeleton" style={{ height: '160px' }} />
      </div>
    </div>
  );
}