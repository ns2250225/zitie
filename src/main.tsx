import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './styles.css';
import '@fontsource/ma-shan-zheng/400.css';
import '@fontsource/zhi-mang-xing/400.css';
import '@fontsource/liu-jian-mao-cao/400.css';
import '@fontsource/long-cang/400.css';
import '@fontsource/zcool-xiaowei/400.css';
import './grid-rendering.css';

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js'));
