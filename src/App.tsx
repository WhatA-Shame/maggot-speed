import React, { useState } from 'react';
import EditorStudio from './components/EditorStudio.tsx';
import PromptHandbook from './components/PromptHandbook.tsx';

type 导航标签 = '玩游戏' | '编辑器' | '规则库';

export default function App() {
  const [当前标签, 设置当前标签] = useState<导航标签>('玩游戏');
  // 每次画完角色把键 +1，强制 iframe 重新加载 —— 涂鸦是从 localStorage 读的
  const [游戏键, 设置游戏键] = useState(0);

  const 去游戏 = () => {
    设置游戏键((k) => k + 1);
    设置当前标签('玩游戏');
  };

  return (
    <div className="flex flex-col h-screen w-screen bg-zinc-950 text-zinc-100 overflow-hidden font-sans select-none">
      {/* 顶部极简导航栏 */}
      <header className="h-14 bg-zinc-900 border-b border-zinc-800 px-5 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="text-base font-black tracking-wide text-amber-400">
            区区飞车
          </div>
        </div>

        {/* 导航标签切换 */}
        <nav className="flex items-center gap-1 bg-zinc-950 p-1 rounded-lg border border-zinc-800">
          {(['玩游戏', '编辑器', '规则库'] as 导航标签[]).map((标签) => (
            <button
              key={标签}
              onClick={() => 设置当前标签(标签)}
              className={`px-4 py-1.5 text-xs font-bold rounded transition-colors ${
                当前标签 === 标签
                  ? 'bg-amber-500 text-zinc-950 font-black shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900'
              }`}
            >
              {标签}
            </button>
          ))}
        </nav>
      </header>

      {/* 主界面切换内容 */}
      <main className="flex-1 relative overflow-hidden bg-zinc-950">
        {/* 玩游戏：原版游戏，选角列表最后一行是「我的涂鸦」 */}
        {当前标签 === '玩游戏' && (
          <div className="w-full h-full relative">
            <iframe
              key={游戏键}
              src="/original/index.html?v=4"
              className="w-full h-full border-0 block"
              title="区区飞车"
              allow="autoplay"
              sandbox="allow-scripts allow-same-origin allow-forms allow-pointer-lock"
            />
          </div>
        )}

        {/* 编辑器：画角色 → 生成 → 存进存档 → 直接进游戏 */}
        {当前标签 === '编辑器' && <EditorStudio on去跑道={去游戏} />}

        {/* 规则库：纯中文无外文无emoji的规则提示词一键复制 */}
        {当前标签 === '规则库' && <PromptHandbook />}
      </main>
    </div>
  );
}
