using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Effects;
using System.Windows.Media.Imaging;
using WPath = System.Windows.Shapes.Path;
using System.Windows.Threading;
using Microsoft.VisualBasic.FileIO;
using Microsoft.Win32;

namespace AigoPetCompanion
{
    internal static class Native
    {
        public const int GWL_EXSTYLE = -20;
        public const int WS_EX_TRANSPARENT = 0x00000020;
        public const int WS_EX_TOOLWINDOW = 0x00000080;
        public const int WS_EX_NOACTIVATE = 0x08000000;

        [DllImport("user32.dll")]
        public static extern int GetWindowLong(IntPtr hWnd, int nIndex);

        [DllImport("user32.dll")]
        public static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);

        [StructLayout(LayoutKind.Sequential)]
        public struct SHQUERYRBINFO
        {
            public int cbSize;
            public long i64Size;
            public long i64NumItems;
        }

        [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
        public static extern int SHQueryRecycleBin(string pszRootPath, ref SHQUERYRBINFO pSHQueryRBInfo);
    }

    internal sealed class PetState
    {
        public long LastFullUtcTicks { get; set; }
        public bool Hungry { get; set; }
        public long LastInteractionUtcTicks { get; set; }
        public long LastIdleBubbleUtcTicks { get; set; }
        public double Left { get; set; }
        public double Top { get; set; }
        public bool HasPosition { get; set; }
    }

    internal sealed class BubbleWindow : Window
    {
        private readonly TextBlock _text;
        private readonly Border _box;

        public BubbleWindow()
        {
            WindowStyle = WindowStyle.None;
            AllowsTransparency = true;
            Background = Brushes.Transparent;
            ShowInTaskbar = false;
            Topmost = true;
            ShowActivated = false;
            Focusable = false;
            IsHitTestVisible = false;
            ResizeMode = ResizeMode.NoResize;
            SizeToContent = SizeToContent.WidthAndHeight;

            var grid = new Grid();
            grid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
            grid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });

            _box = new Border();
            _box.Background = new SolidColorBrush(Color.FromArgb(244, 255, 250, 245));
            _box.BorderBrush = new SolidColorBrush(Color.FromRgb(232, 180, 208));
            _box.BorderThickness = new Thickness(1.4);
            _box.CornerRadius = new CornerRadius(12);
            _box.Padding = new Thickness(12, 8, 12, 8);
            _box.Effect = new DropShadowEffect { BlurRadius = 12, ShadowDepth = 2, Direction = 270, Opacity = 0.22, Color = Color.FromRgb(80, 50, 90) };
            _text = new TextBlock();
            _text.FontFamily = new FontFamily("Microsoft YaHei UI");
            _text.FontSize = 13.5;
            _text.Foreground = new SolidColorBrush(Color.FromRgb(74, 52, 87));
            _text.TextWrapping = TextWrapping.Wrap;
            _text.MaxWidth = 230;
            _text.LineHeight = 20;
            _box.Child = _text;
            Grid.SetRow(_box, 0);
            grid.Children.Add(_box);

            var tail = new WPath();
            tail.Data = Geometry.Parse("M 0,0 L 18,0 L 9,9 Z");
            tail.Fill = new SolidColorBrush(Color.FromRgb(255, 250, 245));
            tail.Width = 18;
            tail.Height = 9;
            tail.HorizontalAlignment = HorizontalAlignment.Center;
            tail.Margin = new Thickness(0, -1, 0, 0);
            Grid.SetRow(tail, 1);
            grid.Children.Add(tail);

            Content = grid;
        }

        protected override void OnSourceInitialized(EventArgs e)
        {
            base.OnSourceInitialized(e);
            IntPtr hwnd = new WindowInteropHelper(this).Handle;
            int ex = Native.GetWindowLong(hwnd, Native.GWL_EXSTYLE);
            Native.SetWindowLong(hwnd, Native.GWL_EXSTYLE, ex | Native.WS_EX_TRANSPARENT | Native.WS_EX_NOACTIVATE | Native.WS_EX_TOOLWINDOW);
        }

        public void ShowText(string text, PetWindow pet)
        {
            _text.Text = text;
            if (!IsVisible) Show();
            UpdateLayout();
            Reposition(pet);
        }

        public void Reposition(PetWindow pet)
        {
            if (!IsVisible) return;
            double w = ActualWidth;
            double h = ActualHeight;
            if (w <= 0 || h <= 0) return;
            // place the tail tip just above the character's head (head starts ~24 DIPs down in the 256 frame)
            double center = pet.Left + pet.Width / 2.0;
            double left = center - w / 2.0;
            double top = pet.Top + 26 - h;
            Rect wa = SystemParameters.WorkArea;
            if (left < wa.Left + 4) left = wa.Left + 4;
            if (left + w > wa.Right - 4) left = wa.Right - 4 - w;
            if (top < wa.Top + 4) top = wa.Top + 4;
            Left = left;
            Top = top;
        }
    }

    internal sealed class PetWindow : Window
    {
        private const int IdleBubbleMinutes = 5;
        private const int HungerMinutes = 60;
        private const int SleepMinutes = 10;
        private const int EatDurationSeconds = 75;
        private const int BubbleSeconds = 8;
        private const int HungryBubbleSeconds = 15;
        private const int EatingBubbleSeconds = 9;

        private readonly string _baseDir;
        private readonly string _dataDir;
        private readonly string _statePath;
        private readonly string _bubblePath;
        private readonly string _logPath;
        private readonly string _framesDir;
        private readonly string _foodDir;

        private readonly Image _petImage;
        private readonly Image _foodImage;
        private readonly Canvas _canvas;
        private readonly BubbleWindow _bubble;
        private readonly JavaScriptSerializer _json;

        private readonly Dictionary<string, List<BitmapImage>> _frameCache = new Dictionary<string, List<BitmapImage>>();
        private readonly List<string> _cacheOrder = new List<string>();
        private readonly Dictionary<string, List<string>> _lines = new Dictionary<string, List<string>>();
        private readonly Random _rnd = new Random();

        private readonly DispatcherTimer _frameTimer;
        private readonly DispatcherTimer _foodTimer;
        private readonly DispatcherTimer _logicTimer;
        private readonly DispatcherTimer _bubbleTimer;

        // animation playback
        private string _currentAction = "";
        private List<BitmapImage> _currentFrames;
        private int _frameIndex;
        private double _currentFps = 24;
        private bool _loop;
        private Action _onAnimDone;
        private string _baseAction = "swing";
        private DateTime _overrideUntil = DateTime.MinValue;
        private bool _overrideActive;
        private string _overrideAction = "";

        // pet state
        private bool _hungry;
        private bool _eating;
        private bool _sleeping;
        private bool _balled;
        private bool _unballing;
        private DateTime _lastFullUtc;
        private DateTime _lastInteractionUtc;
        private DateTime _lastIdleBubbleUtc;
        private DateTime _eatingStartUtc;
        private DateTime _nextRandomActionUtc;
        private DateTime _nextStateBubbleUtc;
        private DateTime _lastStateSaveUtc;
        private int _recycleCount;
        private int _prevRecycleCount;
        private string _lastModeText = "";
        private double _eatDurationSec = EatDurationSeconds;

        // dragging
        private bool _mouseDown;
        private bool _dragging;
        private Point _dragStartDip;
        private double _dragStartLeft;
        private double _dragStartTop;

        private readonly string[] _idleBubbleKeys = new string[] { "idle" };
        private int _foodStage;

        public PetWindow(string[] args)
        {
            _baseDir = AppDomain.CurrentDomain.BaseDirectory;
            _dataDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "AigoCompanionPet");
            _statePath = Path.Combine(_dataDir, "state.json");
            _bubblePath = Path.Combine(_dataDir, "bubbles.txt");
            _logPath = Path.Combine(_dataDir, "pet.log");
            _framesDir = Path.Combine(_baseDir, "assets", "frames");
            _foodDir = Path.Combine(_baseDir, "assets", "food");
            _json = new JavaScriptSerializer();
            try { Directory.CreateDirectory(_dataDir); } catch { }

            Title = "AigoPet";
            WindowStyle = WindowStyle.None;
            AllowsTransparency = true;
            Background = Brushes.Transparent;
            ResizeMode = ResizeMode.NoResize;
            ShowInTaskbar = false;
            Topmost = true;
            Width = 256;
            Height = 256;

            _canvas = new Canvas();
            _canvas.Width = 256;
            _canvas.Height = 256;
            _canvas.Background = null;

            _petImage = new Image();
            _petImage.Width = 256;
            _petImage.Height = 256;
            _petImage.Stretch = Stretch.Uniform;
            _petImage.AllowDrop = true;
            _petImage.Cursor = Cursors.Hand;
            Canvas.SetLeft(_petImage, 0);
            Canvas.SetTop(_petImage, 0);

            _foodImage = new Image();
            _foodImage.Width = 84;
            _foodImage.Height = 84;
            _foodImage.Stretch = Stretch.Uniform;
            _foodImage.Visibility = Visibility.Collapsed;
            _foodImage.IsHitTestVisible = false;
            Canvas.SetLeft(_foodImage, 138);
            Canvas.SetTop(_foodImage, 108);
            var rot = new RotateTransform(-10, 42, 42);
            _foodImage.RenderTransform = rot;

            _canvas.Children.Add(_petImage);
            _canvas.Children.Add(_foodImage);
            Content = _canvas;

            _petImage.MouseLeftButtonDown += OnMouseLeftButtonDown;
            _petImage.MouseMove += OnMouseMove;
            _petImage.MouseLeftButtonUp += OnMouseLeftButtonUp;
            _petImage.MouseRightButtonUp += OnMouseRightButtonUp;
            _petImage.MouseEnter += OnMouseEnterPet;
            _petImage.DragEnter += OnDragEnter;
            _petImage.DragOver += OnDragEnter;
            _petImage.Drop += OnDrop;
            this.LocationChanged += delegate { if (_bubble != null && _bubble.IsVisible) _bubble.Reposition(this); };
            this.Closed += OnClosed;

            LoadBubbleLines();
            LoadState(args);

            _bubble = new BubbleWindow();

            _frameTimer = new DispatcherTimer(DispatcherPriority.Render);
            _frameTimer.Tick += OnFrameTick;

            _foodTimer = new DispatcherTimer();
            _foodTimer.Interval = TimeSpan.FromMilliseconds(380);
            _foodTimer.Tick += OnFoodTick;

            _logicTimer = new DispatcherTimer();
            _logicTimer.Interval = TimeSpan.FromMilliseconds(1000);
            _logicTimer.Tick += OnLogicTick;

            _bubbleTimer = new DispatcherTimer();
            _bubbleTimer.Tick += delegate
            {
                _bubbleTimer.Stop();
                if (_bubble.IsVisible) _bubble.Hide();
            };

            // parse debug / test args
            bool testBubble = false;
            string testMode = "";
            for (int i = 0; i < args.Length; i++)
            {
                string a = args[i];
                if (a == "--test-bubble") testBubble = true;
                else if (a == "--test-hungry") testMode = "hungry";
                else if (a == "--test-eating") testMode = "eating";
                else if (a == "--test-sleepy") testMode = "sleepy";
                else if (a == "--eat-seconds" && i + 1 < args.Length)
                {
                    double v;
                    if (double.TryParse(args[i + 1], out v) && v > 0) _eatDurationSec = v;
                }
            }
            if (testMode == "hungry") { _hungry = true; _eating = false; _sleeping = false; _lastFullUtc = DateTime.MinValue; }
            if (testMode == "eating") { _hungry = true; _eating = true; _eatingStartUtc = DateTime.UtcNow; }
            if (testMode == "sleepy") { _sleeping = true; }
            if (testBubble) { _lastInteractionUtc = DateTime.UtcNow.AddMinutes(-IdleBubbleMinutes - 1); _lastIdleBubbleUtc = _lastInteractionUtc; }

            this.Loaded += delegate
            {
                PlayInitial(args, testMode);
            };
        }

        protected override void OnSourceInitialized(EventArgs e)
        {
            base.OnSourceInitialized(e);
            IntPtr hwnd = new WindowInteropHelper(this).Handle;
            int ex = Native.GetWindowLong(hwnd, Native.GWL_EXSTYLE);
            Native.SetWindowLong(hwnd, Native.GWL_EXSTYLE, ex | Native.WS_EX_TOOLWINDOW | Native.WS_EX_NOACTIVATE);
        }

        // ------------------------------------------------------------ logging / config
        private void Log(string msg)
        {
            try
            {
                File.AppendAllText(_logPath, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + " " + msg + "\r\n", Encoding.UTF8);
            }
            catch { }
        }

        private void LoadBubbleLines()
        {
            Dictionary<string, List<string>> defaults = new Dictionary<string, List<string>>();
            defaults["idle"] = new List<string>(new string[] {
                "好无聊呀…陪我玩一会儿嘛～", "你已经好久没理我了…", "戳戳我嘛，我在这里哦～", "记得喝口水，休息一下眼睛呀！", "盯——你在忙什么呢？", "要不要摸摸我的头呀～"
            });
            defaults["sleepy"] = new List<string>(new string[] { "呼…好困…先睡一会儿…", "Zzz…", "唔…别吵我嘛…" });
            defaults["hungry"] = new List<string>(new string[] {
                "肚子好饿…把不要的文件放进回收站吧！", "咕噜咕噜…我饿了…", "回收站里有吃的吗…？", "喂我嘛～把文件放进回收站就好啦！"
            });
            defaults["eating"] = new List<string>(new string[] { "嚼嚼嚼…真好吃！", "啊呜啊呜～", "好吃！再来一点～", "吧唧吧唧…" });
            defaults["full"] = new List<string>(new string[] { "吃饱啦～谢谢投喂！", "好满足呀～", "肚子圆滚滚的～" });
            defaults["empty"] = new List<string>(new string[] { "呜…回收站被清空啦，我又饿了…", "诶？没有吃的了…又饿了…" });
            defaults["drop"] = new List<string>(new string[] { "谢谢你！我开动啦～", "哇！有好吃的！", "吧唧吧唧～谢谢投喂！" });
            defaults["wake"] = new List<string>(new string[] { "唔…醒啦～", "你回来啦！" });
            defaults["click"] = new List<string>(new string[] { "嘿嘿～", "干嘛呀～", "哼！", "别戳我啦～", "再戳就要咬你啦！" });

            if (!File.Exists(_bubblePath))
            {
                var sb = new StringBuilder();
                sb.AppendLine("# 桌宠说话文案，每行格式：类型: 文案");
                sb.AppendLine("# 可用类型：idle（5分钟没互动）、hungry（饿了）、eating（吃饭中）、full（吃饱）、empty（回收站空了）、sleepy（睡觉）、drop（投喂）、wake（醒来）、click（点击）");
                sb.AppendLine("# 修改后重启桌宠即可生效");
                foreach (var kv in defaults)
                {
                    foreach (string line in kv.Value) sb.AppendLine(kv.Key + ": " + line);
                }
                try { File.WriteAllText(_bubblePath, sb.ToString(), new UTF8Encoding(false)); } catch { }
            }

            _lines.Clear();
            foreach (var kv in defaults) _lines[kv.Key] = new List<string>(kv.Value);
            try
            {
                var parsed = new Dictionary<string, List<string>>();
                foreach (string raw in File.ReadAllLines(_bubblePath, Encoding.UTF8))
                {
                    string line = raw.Trim();
                    if (line.Length == 0 || line.StartsWith("#")) continue;
                    int idx = line.IndexOf(':');
                    if (idx <= 0) idx = line.IndexOf('：');
                    if (idx <= 0) continue;
                    string key = line.Substring(0, idx).Trim().ToLowerInvariant();
                    string val = line.Substring(idx + 1).Trim();
                    if (val.Length == 0) continue;
                    if (!parsed.ContainsKey(key)) parsed[key] = new List<string>();
                    parsed[key].Add(val);
                }
                foreach (var kv in parsed)
                {
                    if (kv.Value.Count > 0) _lines[kv.Key] = kv.Value;
                }
            }
            catch (Exception ex) { Log("load bubbles error: " + ex.Message); }
        }

        private string PickLine(string key)
        {
            List<string> list;
            if (!_lines.TryGetValue(key, out list) || list.Count == 0) return "";
            return list[_rnd.Next(list.Count)];
        }

        // ------------------------------------------------------------ state persistence
        private void LoadState(string[] args)
        {
            DateTime now = DateTime.UtcNow;
            _lastFullUtc = now;
            _lastInteractionUtc = now;
            _lastIdleBubbleUtc = now;
            double left = SystemParameters.WorkArea.Right - 256 - 24;
            double top = SystemParameters.WorkArea.Bottom - 256 - 12;

            if (File.Exists(_statePath))
            {
                try
                {
                    string json = File.ReadAllText(_statePath, Encoding.UTF8).TrimStart('\uFEFF');
                    PetState st = _json.Deserialize<PetState>(json);
                    if (st != null)
                    {
                        if (st.LastFullUtcTicks > 0) _lastFullUtc = new DateTime(st.LastFullUtcTicks, DateTimeKind.Utc);
                        _hungry = st.Hungry;
                        if (st.LastInteractionUtcTicks > 0) _lastInteractionUtc = new DateTime(st.LastInteractionUtcTicks, DateTimeKind.Utc);
                        if (st.LastIdleBubbleUtcTicks > 0) _lastIdleBubbleUtc = new DateTime(st.LastIdleBubbleUtcTicks, DateTimeKind.Utc);
                        if (st.HasPosition) { left = st.Left; top = st.Top; }
                    }
                }
                catch (Exception ex) { Log("load state error: " + ex.Message); }
            }
            Rect wa = SystemParameters.WorkArea;
            if (left < wa.Left || left > wa.Right - 64) left = wa.Right - 256 - 24;
            if (top < wa.Top || top > wa.Bottom - 64) top = wa.Bottom - 256 - 12;
            Left = left;
            Top = top;
        }

        private void SaveState()
        {
            try
            {
                PetState st = new PetState();
                st.LastFullUtcTicks = _lastFullUtc == DateTime.MinValue ? 0 : _lastFullUtc.Ticks;
                st.Hungry = _hungry || _eating;
                st.LastInteractionUtcTicks = _lastInteractionUtc.Ticks;
                st.LastIdleBubbleUtcTicks = _lastIdleBubbleUtc.Ticks;
                st.Left = Left;
                st.Top = Top;
                st.HasPosition = true;
                File.WriteAllText(_statePath, _json.Serialize(st), new UTF8Encoding(false));
                _lastStateSaveUtc = DateTime.UtcNow;
            }
            catch (Exception ex) { Log("save state error: " + ex.Message); }
        }

        // ------------------------------------------------------------ animation engine
        private List<BitmapImage> LoadFrames(string action)
        {
            List<BitmapImage> cached;
            if (_frameCache.TryGetValue(action, out cached))
            {
                _cacheOrder.Remove(action);
                _cacheOrder.Add(action);
                return cached;
            }
            string dir = Path.Combine(_framesDir, action);
            var frames = new List<BitmapImage>();
            if (Directory.Exists(dir))
            {
                string[] files = Directory.GetFiles(dir, "*.png");
                Array.Sort(files, StringComparer.OrdinalIgnoreCase);
                foreach (string f in files)
                {
                    try
                    {
                        var bmp = new BitmapImage();
                        bmp.BeginInit();
                        bmp.CacheOption = BitmapCacheOption.OnLoad;
                        bmp.UriSource = new Uri(f, UriKind.Absolute);
                        bmp.EndInit();
                        bmp.Freeze();
                        frames.Add(bmp);
                    }
                    catch { }
                }
            }
            if (frames.Count == 0)
            {
                Log("no frames for action: " + action);
                return null;
            }
            _frameCache[action] = frames;
            _cacheOrder.Add(action);
            while (_cacheOrder.Count > 4)
            {
                string old = _cacheOrder[0];
                _cacheOrder.RemoveAt(0);
                if (old != _currentAction) _frameCache.Remove(old);
            }
            return frames;
        }

        private double FpsFor(string action)
        {
            if (action == "blinkLeft" || action == "blinkRight" || action == "popInLeft") return 12;
            return 24;
        }

        private void Play(string action, bool loop, Action onDone)
        {
            List<BitmapImage> frames = LoadFrames(action);
            if (frames == null) return;
            _currentAction = action;
            _currentFrames = frames;
            _frameIndex = 0;
            _currentFps = FpsFor(action);
            _loop = loop;
            _onAnimDone = onDone;
            _petImage.Source = frames[0];
            _frameTimer.Stop();
            _frameTimer.Interval = TimeSpan.FromMilliseconds(1000.0 / _currentFps);
            _frameTimer.Start();
        }

        private void OnFrameTick(object sender, EventArgs e)
        {
            if (_currentFrames == null || _currentFrames.Count == 0) return;
            _frameIndex++;
            if (_frameIndex >= _currentFrames.Count)
            {
                if (_loop)
                {
                    _frameIndex = 0;
                }
                else
                {
                    _frameIndex = _currentFrames.Count - 1;
                    _frameTimer.Stop();
                    Action cb = _onAnimDone;
                    _onAnimDone = null;
                    if (cb != null) cb();
                    return;
                }
            }
            _petImage.Source = _currentFrames[_frameIndex];

            // walking movement
            if (_overrideActive && (_overrideAction == "walkLeft" || _overrideAction == "walkRight"))
            {
                Rect wa = SystemParameters.WorkArea;
                double step = 1.15;
                if (_overrideAction == "walkLeft")
                {
                    double nl = Left - step;
                    if (nl <= wa.Left) { nl = wa.Left; StopOverride(); }
                    Left = nl;
                }
                else
                {
                    double nl = Left + step;
                    if (nl + Width >= wa.Right) { nl = wa.Right - Width; StopOverride(); }
                    Left = nl;
                }
            }
        }

        private void PlayTemp(string action, double seconds)
        {
            _overrideActive = true;
            _overrideAction = action;
            _overrideUntil = DateTime.UtcNow.AddSeconds(seconds);
            Play(action, true, null);
        }

        private void StopOverride()
        {
            _overrideActive = false;
            _overrideAction = "";
            _overrideUntil = DateTime.MinValue;
            PlayBase();
        }

        private void PlayInitial(string[] args, string testMode)
        {
            _recycleCount = QueryRecycleBinCount();
            _prevRecycleCount = _recycleCount;

            if (testMode == "hungry") { _baseAction = "grievance"; Play("grievance", true, null); ShowBubble(PickLine("hungry"), BubbleSeconds); }
            else if (testMode == "eating") { _baseAction = "happy"; _foodImage.Visibility = Visibility.Visible; StartFoodTimer(); Play("happy", true, null); ShowBubble(PickLine("eating"), BubbleSeconds); }
            else if (testMode == "sleepy") { _baseAction = "sleepy"; Play("sleepy", true, null); ShowBubble(PickLine("sleepy"), BubbleSeconds); }
            else
            {
                _baseAction = "swing";
                Play("open", false, delegate { PlayBase(); });
            }
            _logicTimer.Start();
            _nextRandomActionUtc = DateTime.UtcNow.AddSeconds(8);
            _nextStateBubbleUtc = DateTime.UtcNow.AddSeconds(4);
        }

        private void PlayBase()
        {
            if (_balled) return;
            if (_eating)
            {
                _baseAction = "happy";
                _foodImage.Visibility = Visibility.Visible;
                StartFoodTimer();
                Play("happy", true, null);
            }
            else
            {
                StopFoodTimer();
                _foodImage.Visibility = Visibility.Collapsed;
                if (_hungry) _baseAction = "grievance";
                else if (_sleeping) _baseAction = "sleepy";
                else _baseAction = "swing";
                Play(_baseAction, true, null);
            }
        }

        private void RefreshBaseMode()
        {
            if (_overrideActive) return;
            if (_balled) return;
            PlayBase();
        }

        private void StartFoodTimer()
        {
            _foodStage = 0;
            UpdateFoodImage();
            _foodTimer.Start();
        }

        private void StopFoodTimer()
        {
            _foodTimer.Stop();
            _foodStage = 0;
        }

        private void UpdateFoodImage()
        {
            string name = "onigiri_full.png";
            if (_foodStage == 1) name = "onigiri_half.png";
            else if (_foodStage == 2) name = "onigiri_small.png";
            string p = Path.Combine(_foodDir, name);
            try
            {
                var bmp = new BitmapImage();
                bmp.BeginInit();
                bmp.CacheOption = BitmapCacheOption.OnLoad;
                bmp.UriSource = new Uri(p, UriKind.Absolute);
                bmp.EndInit();
                bmp.Freeze();
                _foodImage.Source = bmp;
            }
            catch { }
            // little bounce
            double offset = (_foodStage % 2 == 0) ? 0 : -5;
            Canvas.SetTop(_foodImage, 108 + offset);
        }

        private void OnFoodTick(object sender, EventArgs e)
        {
            _foodStage = (_foodStage + 1) % 3;
            UpdateFoodImage();
        }

        // ------------------------------------------------------------ bubble
        private void ShowBubble(string text, int seconds)
        {
            if (string.IsNullOrEmpty(text)) return;
            _bubble.ShowText(text, this);
            _bubbleTimer.Stop();
            _bubbleTimer.Interval = TimeSpan.FromSeconds(seconds);
            _bubbleTimer.Start();
        }

        // ------------------------------------------------------------ recycle bin
        private int QueryRecycleBinCount()
        {
            try
            {
                var info = new Native.SHQUERYRBINFO();
                info.cbSize = Marshal.SizeOf(typeof(Native.SHQUERYRBINFO));
                int hr = Native.SHQueryRecycleBin(null, ref info);
                if (hr != 0) return 0;
                if (info.i64NumItems < 0) return 0;
                if (info.i64NumItems > int.MaxValue) return int.MaxValue;
                return (int)info.i64NumItems;
            }
            catch (Exception ex) { Log("query recycle error: " + ex.Message); return 0; }
        }

        private int MovePathsToRecycleBin(string[] paths)
        {
            int ok = 0;
            foreach (string p in paths)
            {
                try
                {
                    if (Directory.Exists(p))
                    {
                        FileSystem.DeleteDirectory(p, UIOption.OnlyErrorDialogs, RecycleOption.SendToRecycleBin);
                        ok++;
                    }
                    else if (File.Exists(p))
                    {
                        FileSystem.DeleteFile(p, UIOption.OnlyErrorDialogs, RecycleOption.SendToRecycleBin);
                        ok++;
                    }
                }
                catch (Exception ex) { Log("recycle move failed: " + p + " -> " + ex.Message); }
            }
            return ok;
        }

        private void StartEating()
        {
            _eating = true;
            _hungry = true;
            _sleeping = false;
            _eatingStartUtc = DateTime.UtcNow;
            _overrideActive = false;
            _baseAction = "happy";
            _foodImage.Visibility = Visibility.Visible;
            StartFoodTimer();
            Play("happy", true, null);
            _nextStateBubbleUtc = DateTime.UtcNow.AddSeconds(EatingBubbleSeconds);
            Log("start eating");
        }

        private void StopEatingToFull()
        {
            _eating = false;
            _hungry = false;
            _lastFullUtc = DateTime.UtcNow;
            _overrideActive = false;
            StopFoodTimer();
            _foodImage.Visibility = Visibility.Collapsed;
            _baseAction = "swing";
            PlayBase();
            ShowBubble(PickLine("full"), BubbleSeconds);
            _lastInteractionUtc = DateTime.UtcNow;
            Log("full");
            SaveState();
        }

        private void BecomeHungry(string bubbleKey)
        {
            _hungry = true;
            _sleeping = false;
            _overrideActive = false;
            StopFoodTimer();
            _foodImage.Visibility = Visibility.Collapsed;
            _baseAction = "grievance";
            PlayBase();
            _nextStateBubbleUtc = DateTime.UtcNow.AddSeconds(HungryBubbleSeconds);
            string line = PickLine(bubbleKey);
            if (string.IsNullOrEmpty(line)) line = PickLine("hungry");
            ShowBubble(line, BubbleSeconds + 2);
            Log("hungry (" + bubbleKey + ")");
            SaveState();
        }

        // ------------------------------------------------------------ main logic
        private void OnLogicTick(object sender, EventArgs e)
        {
            DateTime now = DateTime.UtcNow;
            _recycleCount = QueryRecycleBinCount();

            // override expiry
            if (_overrideActive && now >= _overrideUntil)
            {
                StopOverride();
            }

            // eating -> full or back to hungry
            if (_eating)
            {
                if (_recycleCount <= 0)
                {
                    _eating = false;
                    StopFoodTimer();
                    _foodImage.Visibility = Visibility.Collapsed;
                    BecomeHungry("empty");
                }
                else if ((now - _eatingStartUtc).TotalSeconds >= _eatDurationSec)
                {
                    StopEatingToFull();
                    _nextRandomActionUtc = now.AddSeconds(6);
                }
            }
            else
            {
                if (_hungry)
                {
                    if (_recycleCount > 0)
                    {
                        StartEating();
                    }
                }
                else
                {
                    // recycle bin became empty after having items -> hungry again
                    if (_prevRecycleCount > 0 && _recycleCount == 0)
                    {
                        _lastFullUtc = DateTime.MinValue;
                        BecomeHungry("empty");
                        _nextRandomActionUtc = now.AddSeconds(5);
                    }
                    else if (_lastFullUtc != DateTime.MinValue && (now - _lastFullUtc).TotalMinutes >= HungerMinutes)
                    {
                        BecomeHungry("hungry");
                        _nextRandomActionUtc = now.AddSeconds(5);
                    }
                }
            }

            // sleep when idle (only in normal mode)
            if (!_hungry && !_eating && !_balled && !_sleeping && (now - _lastInteractionUtc).TotalMinutes >= SleepMinutes)
            {
                _sleeping = true;
                _overrideActive = false;
                RefreshBaseMode();
                _lastIdleBubbleUtc = now;
                ShowBubble(PickLine("sleepy"), BubbleSeconds);
                Log("sleep");
            }

            // periodic bubbles
            if (_hungry && !_eating)
            {
                if (now >= _nextStateBubbleUtc)
                {
                    ShowBubble(PickLine("hungry"), BubbleSeconds);
                    _nextStateBubbleUtc = now.AddSeconds(HungryBubbleSeconds);
                }
            }
            else if (_eating)
            {
                if (now >= _nextStateBubbleUtc)
                {
                    ShowBubble(PickLine("eating"), 5);
                    _nextStateBubbleUtc = now.AddSeconds(EatingBubbleSeconds);
                }
            }
            else if (_sleeping)
            {
                if ((now - _lastIdleBubbleUtc).TotalMinutes >= IdleBubbleMinutes)
                {
                    ShowBubble(PickLine("sleepy"), BubbleSeconds);
                    _lastIdleBubbleUtc = now;
                }
            }
            else if (!_balled)
            {
                DateTime last = _lastInteractionUtc > _lastIdleBubbleUtc ? _lastInteractionUtc : _lastIdleBubbleUtc;
                if ((now - last).TotalMinutes >= IdleBubbleMinutes)
                {
                    ShowBubble(PickLine("idle"), BubbleSeconds);
                    _lastIdleBubbleUtc = now;
                }
            }

            // random idle animation
            if (!_hungry && !_eating && !_sleeping && !_balled && !_overrideActive && now >= _nextRandomActionUtc)
            {
                int roll = _rnd.Next(100);
                if (roll < 22)
                {
                    PlayTemp("wink", 1.6);
                    _nextRandomActionUtc = now.AddSeconds(5 + _rnd.Next(5));
                }
                else if (roll < 50)
                {
                    PlayTemp("happy", 3.0);
                    _nextRandomActionUtc = now.AddSeconds(6 + _rnd.Next(6));
                }
                else if (roll < 72)
                {
                    PlayTemp("swing", 3.5);
                    _nextRandomActionUtc = now.AddSeconds(6 + _rnd.Next(6));
                }
                else if (roll < 86)
                {
                    PlayTemp("grievance", 3.0);
                    _nextRandomActionUtc = now.AddSeconds(8 + _rnd.Next(6));
                }
                else
                {
                    Rect wa = SystemParameters.WorkArea;
                    bool goLeft = Left > wa.Left + 80 && (_rnd.Next(2) == 0 || Left + Width > wa.Right - 80);
                    if (goLeft) PlayTemp("walkLeft", 4.0);
                    else PlayTemp("walkRight", 4.0);
                    _nextRandomActionUtc = now.AddSeconds(9 + _rnd.Next(6));
                }
            }

            if ((now - _lastStateSaveUtc).TotalSeconds >= 30) SaveState();
            _prevRecycleCount = _recycleCount;
        }

        // ------------------------------------------------------------ interaction
        private Point GetCursorDip()
        {
            Point screen = PointToScreen(Mouse.GetPosition(this));
            PresentationSource src = PresentationSource.FromVisual(this);
            if (src != null && src.CompositionTarget != null)
            {
                return src.CompositionTarget.TransformFromDevice.Transform(screen);
            }
            return screen;
        }

        private void MarkInteraction()
        {
            _lastInteractionUtc = DateTime.UtcNow;
            if (_sleeping)
            {
                _sleeping = false;
                RefreshBaseMode();
                ShowBubble(PickLine("wake"), 4);
            }
        }

        private void ToggleBall()
        {
            if (_unballing) return;
            MarkInteraction();
            if (!_balled)
            {
                _balled = true;
                _overrideActive = false;
                StopFoodTimer();
                _foodImage.Visibility = Visibility.Collapsed;
                Play("balling", false, delegate { /* hold last frame */ });
                ShowBubble("变成球啦～", 3);
            }
            else
            {
                _unballing = true;
                Play("unBalling", false, delegate
                {
                    _unballing = false;
                    _balled = false;
                    PlayBase();
                });
            }
        }

        private void OnMouseLeftButtonDown(object sender, MouseButtonEventArgs e)
        {
            if (e.ClickCount >= 2)
            {
                ToggleBall();
                e.Handled = true;
                return;
            }
            MarkInteraction();
            _mouseDown = true;
            _dragging = false;
            _dragStartDip = GetCursorDip();
            _dragStartLeft = Left;
            _dragStartTop = Top;
            _petImage.CaptureMouse();
            e.Handled = true;
        }

        private void OnMouseMove(object sender, MouseEventArgs e)
        {
            if (!_mouseDown) return;
            if (e.LeftButton != MouseButtonState.Pressed) { _mouseDown = false; return; }
            Point cur = GetCursorDip();
            double dx = cur.X - _dragStartDip.X;
            double dy = cur.Y - _dragStartDip.Y;
            if (!_dragging && (Math.Abs(dx) > 3 || Math.Abs(dy) > 3)) _dragging = true;
            if (_dragging && !_balled)
            {
                Rect wa = SystemParameters.WorkArea;
                double nl = _dragStartLeft + dx;
                double nt = _dragStartTop + dy;
                if (nl < wa.Left) nl = wa.Left;
                if (nl + Width > wa.Right) nl = wa.Right - Width;
                if (nt < wa.Top) nt = wa.Top;
                if (nt + Height > wa.Bottom) nt = wa.Bottom - Height;
                Left = nl;
                Top = nt;
            }
        }

        private void OnMouseLeftButtonUp(object sender, MouseButtonEventArgs e)
        {
            if (!_mouseDown) return;
            _mouseDown = false;
            _petImage.ReleaseMouseCapture();
            if (_dragging)
            {
                _dragging = false;
                _lastInteractionUtc = DateTime.UtcNow;
                SaveState();
                return;
            }
            // plain click reaction
            _lastInteractionUtc = DateTime.UtcNow;
            if (_balled || _unballing) return;
            if (_hungry && !_eating)
            {
                ShowBubble(PickLine("hungry"), 4);
                PlayTemp("wink", 1.5);
                return;
            }
            if (_eating)
            {
                ShowBubble(PickLine("eating"), 3);
                PlayTemp("happy", 2.0);
                return;
            }
            int roll = _rnd.Next(100);
            if (roll < 15) ShowBubble(PickLine("click"), 3);
            if (roll < 35) PlayTemp("happy", 2.2);
            else if (roll < 60) PlayTemp("swing", 2.2);
            else if (roll < 82) PlayTemp("grievance", 2.2);
            else PlayTemp("wink", 1.5);
        }

        private void OnMouseEnterPet(object sender, MouseEventArgs e)
        {
            if (_hungry || _eating || _sleeping || _balled || _overrideActive) return;
            // occasional greeting wink on hover
            if (_rnd.Next(100) < 25) PlayTemp("wink", 1.2);
        }

        private void OnMouseRightButtonUp(object sender, MouseButtonEventArgs e)
        {
            MarkInteraction();
            ContextMenu menu = BuildContextMenu();
            menu.PlacementTarget = _petImage;
            menu.IsOpen = true;
            e.Handled = true;
        }

        private string ModeText()
        {
            if (_balled) return "团成球";
            if (_eating) return "正在吃饭";
            if (_hungry) return "饿了";
            if (_sleeping) return "睡觉中";
            return "正常";
        }

        private ContextMenu BuildContextMenu()
        {
            ContextMenu menu = new ContextMenu();
            MenuItem status = new MenuItem();
            status.Header = "状态：" + ModeText();
            status.IsEnabled = false;
            menu.Items.Add(status);
            MenuItem rb = new MenuItem();
            string rbText = _recycleCount <= 0 ? "回收站：空" : ("回收站：有 " + _recycleCount + " 项（正在被吃）");
            rb.Header = rbText;
            rb.IsEnabled = false;
            menu.Items.Add(rb);
            menu.Items.Add(new Separator());

            MenuItem reset = new MenuItem();
            reset.Header = "重置饥饿计时";
            reset.Click += delegate
            {
                _hungry = false;
                _eating = false;
                _sleeping = false;
                StopFoodTimer();
                _foodImage.Visibility = Visibility.Collapsed;
                _lastFullUtc = DateTime.UtcNow;
                _lastInteractionUtc = DateTime.UtcNow;
                _overrideActive = false;
                PlayBase();
                ShowBubble(PickLine("full"), 4);
                SaveState();
            };
            menu.Items.Add(reset);

            MenuItem feedHint = new MenuItem();
            feedHint.Header = "投喂：把文件/文件夹拖到我身上";
            feedHint.IsEnabled = false;
            menu.Items.Add(feedHint);

            MenuItem openText = new MenuItem();
            openText.Header = "编辑说话文案…";
            openText.Click += delegate
            {
                try { System.Diagnostics.Process.Start("notepad.exe", "\"" + _bubblePath + "\""); }
                catch { }
            };
            menu.Items.Add(openText);

            menu.Items.Add(new Separator());
            MenuItem exitItem = new MenuItem();
            exitItem.Header = "退出桌宠";
            exitItem.Click += delegate { SaveState(); Close(); };
            menu.Items.Add(exitItem);
            return menu;
        }

        private void OnDragEnter(object sender, DragEventArgs e)
        {
            if (e.Data.GetDataPresent(DataFormats.FileDrop)) e.Effects = DragDropEffects.Copy;
            else e.Effects = DragDropEffects.None;
            e.Handled = true;
        }

        private void OnDrop(object sender, DragEventArgs e)
        {
            e.Handled = true;
            if (!e.Data.GetDataPresent(DataFormats.FileDrop)) return;
            string[] paths = e.Data.GetData(DataFormats.FileDrop) as string[];
            if (paths == null || paths.Length == 0) return;
            MarkInteraction();
            int moved = MovePathsToRecycleBin(paths);
            Log("drop moved " + moved + "/" + paths.Length + " to recycle bin");
            _recycleCount = QueryRecycleBinCount();
            if (moved > 0)
            {
                ShowBubble(PickLine("drop"), BubbleSeconds);
                _hungry = true;
                _sleeping = false;
                _overrideActive = false;
                StartEating();
            }
        }

        private void OnClosed(object sender, EventArgs e)
        {
            try
            {
                _frameTimer.Stop();
                _foodTimer.Stop();
                _logicTimer.Stop();
                _bubbleTimer.Stop();
                SaveState();
                if (_bubble != null) _bubble.Close();
            }
            catch { }
            Application.Current.Shutdown();
        }

        // ------------------------------------------------------------ test helpers
        public void TestShowBubble(string text) { ShowBubble(text, 6); }
        public void TestBubbleNow()
        {
            _lastInteractionUtc = DateTime.UtcNow.AddMinutes(-IdleBubbleMinutes - 1);
            _lastIdleBubbleUtc = DateTime.MinValue;
        }
    }

    internal static class Program
    {
        private static bool HasFrames()
        {
            try
            {
                string dir = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "assets", "frames", "swing");
                return Directory.Exists(dir) && Directory.GetFiles(dir, "*.png").Length > 0;
            }
            catch { return false; }
        }

        private static void EnsureAutoStart(string[] args)
        {
            foreach (string a in args) if (a == "--no-autostart") return;
            try
            {
                string exe = System.Reflection.Assembly.GetExecutingAssembly().Location;
                using (RegistryKey key = Registry.CurrentUser.OpenSubKey("Software\\Microsoft\\Windows\\CurrentVersion\\Run", true))
                {
                    if (key != null) key.SetValue("AigoCompanionPet", "\"" + exe + "\" --autostart");
                }
            }
            catch { }
        }

        [STAThread]
        private static void Main(string[] args)
        {
            if (!HasFrames())
            {
                MessageBox.Show("缺少桌宠动画素材。\n\n请先在仓库根目录运行：\nnode tools/extract_assets.mjs --aigo \"你的AIGO安装目录\"\n\n脚本会从你本机安装的 AIGO 中提取动画帧到 companion_pet/assets/frames。", "AIGO Screen Pet", MessageBoxButton.OK, MessageBoxImage.Information);
                return;
            }
            EnsureAutoStart(args);
            bool createdNew;
            using (Mutex mutex = new Mutex(true, "AigoCompanionPet_SingleInstance_Mutex", out createdNew))
            {
                if (!createdNew) return;
                var app = new Application();
                app.ShutdownMode = ShutdownMode.OnExplicitShutdown;
                var win = new PetWindow(args);
                app.Run(win);
            }
        }
    }
}
