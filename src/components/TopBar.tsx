import React from 'react';

export const TopBar: React.FC = () => {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-[#E5DEC9] bg-[#FBF9F5]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1600px] items-center justify-center gap-2 px-4 sm:px-6 h-14">
        <img
          src="/al-khatib-avatar.jpg"
          alt=""
          aria-hidden="true"
          draggable={false}
          onContextMenu={(event) => event.preventDefault()}
          onDragStart={(event) => event.preventDefault()}
          className="h-10 w-10 select-none rounded-full object-cover"
        />
        <span className="font-heritage text-2xl sm:text-[26px] font-bold tracking-tight text-[#1C1917] whitespace-nowrap shrink-0">
          آل الخطيب
        </span>
      </div>
    </header>
  );
};
