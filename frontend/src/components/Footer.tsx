import { Download } from 'lucide-react';
import { useInstall } from '../hooks/useInstall';
import Logo from './Logo';

export default function Footer() {
  const { available, install } = useInstall();
  return (
    <footer className="mt-16 border-t border-white/10 px-4 pb-28 pt-10 text-sm text-white/45 md:px-12 lg:pb-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Logo />
        {available && (
          <button
            onClick={() => void install()}
            className="inline-flex items-center gap-2 rounded-md border border-white/20 px-4 py-2 text-xs font-bold text-white/80 transition hover:border-brand hover:text-white"
          >
            <Download size={15} /> Cài TRISFLIX về điện thoại
          </button>
        )}
      </div>
      <p className="mt-5 max-w-3xl leading-relaxed">
        Phim trên TRISFLIX đến từ các kho phim công khai: Internet Archive (phim thuộc phạm vi công cộng / giấy phép mở)
        và phim mở của Blender Foundation (CC BY). Mô tả phim lấy từ trang nguồn nên có thể bằng tiếng Anh.
      </p>
      <p className="mt-3">© {new Date().getFullYear()} TRISFLIX</p>
    </footer>
  );
}
