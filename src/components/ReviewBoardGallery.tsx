import { useState } from 'react';
import { ImageOff, Maximize2, X } from 'lucide-react';
import { BOARD_PHOTOS, BoardPhoto } from '../data/flyersReviewData';

export function ReviewBoardGallery() {
  const [selectedPhoto, setSelectedPhoto] = useState<BoardPhoto | null>(null);
  const [failedIds, setFailedIds] = useState<Record<string, boolean>>({});
  const [unitFilter, setUnitFilter] = useState<'all' | 'unit4' | 'unit2' | 'unit1'>('all');

  const filteredPhotos = BOARD_PHOTOS.filter((photo) => {
    const unitLower = photo.unit.toLowerCase();
    if (unitFilter === 'unit4') return unitLower.includes('unit 4');
    if (unitFilter === 'unit2') return unitLower.includes('unit 2');
    if (unitFilter === 'unit1') {
      return !unitLower.includes('unit 2') && !unitLower.includes('unit 4');
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E6DEC8] pb-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#182945]">
            Kho ảnh bảng viết tay trên lớp
          </h2>
          <p className="text-xs sm:text-sm text-[#475569] mt-1">
            Toàn bộ {BOARD_PHOTOS.length} ảnh bảng bài học thực tế của cô giáo dùng để tổng hợp Part 1 và Part 2.
          </p>
        </div>

        <div
          role="group"
          aria-label="Lọc ảnh bảng theo Unit"
          className="inline-flex items-center gap-1 p-1 bg-[#EFE8D8] rounded-xl self-start sm:self-auto"
        >
          <button
            type="button"
            onClick={() => setUnitFilter('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              unitFilter === 'all'
                ? 'bg-[#FFFDF8] text-[#182945] shadow-xs'
                : 'text-[#475569] hover:text-[#182945]'
            }`}
          >
            Tất cả ({BOARD_PHOTOS.length})
          </button>
          <button
            type="button"
            onClick={() => setUnitFilter('unit4')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              unitFilter === 'unit4'
                ? 'bg-[#FFFDF8] text-[#182945] shadow-xs'
                : 'text-[#475569] hover:text-[#182945]'
            }`}
          >
            Unit 4
          </button>
          <button
            type="button"
            onClick={() => setUnitFilter('unit2')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              unitFilter === 'unit2'
                ? 'bg-[#FFFDF8] text-[#182945] shadow-xs'
                : 'text-[#475569] hover:text-[#182945]'
            }`}
          >
            Unit 2
          </button>
          <button
            type="button"
            onClick={() => setUnitFilter('unit1')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              unitFilter === 'unit1'
                ? 'bg-[#FFFDF8] text-[#182945] shadow-xs'
                : 'text-[#475569] hover:text-[#182945]'
            }`}
          >
            Unit 1 &amp; Starter
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredPhotos.map((photo) => {
          const hasFailed = failedIds[photo.id];
          return (
            <article
              key={photo.id}
              className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl overflow-hidden flex flex-col transition-[transform,border-color] duration-150 hover:-translate-y-0.5 hover:border-[#1769AA]/45 shadow-xs"
            >
              <button
                type="button"
                onClick={() => setSelectedPhoto(photo)}
                className="relative aspect-[4/3] w-full bg-[#EFE8D8] overflow-hidden group text-left"
              >
                {hasFailed ? (
                  <div className="w-full h-full flex flex-col items-center justify-center p-4 text-[#64748B]">
                    <ImageOff className="w-6 h-6 mb-2" />
                    <span className="text-xs font-medium text-center">{photo.title}</span>
                  </div>
                ) : (
                  <img
                    src={photo.src}
                    alt={`${photo.unit} - ${photo.title}`}
                    referrerPolicy="no-referrer"
                    onError={() => setFailedIds((prev) => ({ ...prev, [photo.id]: true }))}
                    className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                  />
                )}
                <div className="absolute bottom-2.5 right-2.5 bg-[#182945]/80 text-white p-1.5 rounded-lg opacity-90 group-hover:opacity-100 transition-opacity">
                  <Maximize2 className="w-3.5 h-3.5" />
                </div>
              </button>

              <div className="p-4 space-y-1.5 flex-1">
                <p className="text-xs font-medium text-[#64748B]">
                  {photo.unit} · {photo.date}
                </p>
                <h3 className="font-display text-sm font-bold text-[#182945] leading-snug">
                  {photo.title}
                </h3>
                <p className="text-xs text-[#475569] leading-relaxed line-clamp-3">
                  {photo.topics}
                </p>
              </div>
            </article>
          );
        })}
      </div>

      {selectedPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedPhoto.title}
          className="fixed inset-0 z-50 bg-[#182945]/80 flex items-center justify-center p-4 sm:p-6"
          onClick={() => setSelectedPhoto(null)}
        >
          <div
            className="bg-[#FFFDF8] rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-[#E6DEC8] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-[#E6DEC8]">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#64748B]">
                  {selectedPhoto.unit} · {selectedPhoto.date}
                </p>
                <h4 className="font-display text-sm font-bold text-[#182945] truncate">
                  {selectedPhoto.title}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPhoto(null)}
                aria-label="Đóng ảnh"
                className="p-2 rounded-xl text-[#475569] hover:text-[#182945] hover:bg-[#F3EDE0] transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-[#FBF8F1] overflow-auto flex-1 flex items-center justify-center">
              <img
                src={selectedPhoto.src}
                alt={selectedPhoto.title}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-[72vh] object-contain rounded-xl border border-[#E6DEC8] bg-white"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
