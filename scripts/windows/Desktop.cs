using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Web.WebView2.Core;

class Desktop : Form {
    readonly WebView2 view = new WebView2();
    readonly Process service = new Process();
    const string Home = "http://127.0.0.1:17630/";
    [System.Runtime.InteropServices.DllImport("user32.dll")]
    static extern bool SetProcessDpiAwarenessContext(IntPtr mode);

    [System.Runtime.InteropServices.DllImport("user32.dll")]
    static extern bool ReleaseCapture();
    [System.Runtime.InteropServices.DllImport("user32.dll")]
    static extern IntPtr SendMessage(IntPtr hwnd, int msg, IntPtr wParam, IntPtr lParam);

    void DragCaption() {
        if (Control.MouseButtons != MouseButtons.Left || !ContainsFocus) return;
        Point p = Cursor.Position;
        ReleaseCapture();
        // WM_NCLBUTTONDOWN / HTCAPTION lets Windows handle snap and restore.
        SendMessage(Handle, 0x00A1, (IntPtr)2, (IntPtr)((p.X & 0xffff) | (p.Y << 16)));
    }

    [STAThread]
    static void Main() {
        bool first;
        using (var mutex = new Mutex(true, "KanjubaDesktop", out first)) {
            if (!first) return;
            try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch (EntryPointNotFoundException) {}
            Application.EnableVisualStyles();
            Application.Run(new Desktop());
        }
    }

    readonly NotifyIcon tray = new NotifyIcon();
    bool exiting;
    void Restore() {
        Show();
        WindowState=FormWindowState.Normal;
        Activate();
        tray.Visible=false;
    }


    bool ready, awaitingChoice;
    void ReportState() {
        if(view.CoreWebView2!=null)
            view.CoreWebView2.PostWebMessageAsString(WindowState==FormWindowState.Maximized?"maximized":"normal");
    }
    protected override void WndProc(ref Message m) {
        base.WndProc(ref m);
        if(m.Msg!=0x84 || WindowState!=FormWindowState.Normal)return;
        Point p=PointToClient(Cursor.Position);
        int x=p.X<4 ? -1 : p.X>=ClientSize.Width-4 ? 1 : 0;
        if(p.Y<4)m.Result=(IntPtr)(x==0?12:x<0?13:14);
        else if(p.Y>=ClientSize.Height-4)m.Result=(IntPtr)(x==0?15:x<0?16:17);
        else if(x!=0)m.Result=(IntPtr)(x<0?10:11);
    }
    protected override void OnFormClosing(FormClosingEventArgs e) {
        if(!exiting && ready && (e.CloseReason==CloseReason.UserClosing || e.CloseReason==CloseReason.TaskManagerClosing) && view.CoreWebView2!=null) {
            e.Cancel=true;
            awaitingChoice=true;
            view.CoreWebView2.PostWebMessageAsString("close-request");
        }
        base.OnFormClosing(e);
    }

    Desktop() {
        Text = "看剧吧";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        tray.Icon=Icon;
        tray.Text=Text;
        tray.DoubleClick+=delegate { Restore(); };
        tray.ContextMenuStrip=new ContextMenuStrip();
        tray.ContextMenuStrip.Items.Add("打开看剧吧",null,delegate { Restore(); });
        tray.ContextMenuStrip.Items.Add("退出",null,delegate { exiting=true; Close(); });
        FormClosed+=delegate { tray.Dispose(); };
        BackColor = Color.FromArgb(12,14,18);
        StartPosition = FormStartPosition.CenterScreen;
        FormBorderStyle=FormBorderStyle.None;
        MinimumSize = new Size(760,420);
        BackColor=Color.FromArgb(12,14,18);
        Padding=new Padding(4);
        SizeChanged+=delegate {
            Padding=new Padding(WindowState==FormWindowState.Normal ? 4 : 0);
            if(ready) ReportState();
        };
        var area = Screen.PrimaryScreen.WorkingArea;
        Size = new Size(Math.Min(1440,area.Width * 9/10),Math.Min(920,area.Height * 9/10));
        view.Dock = DockStyle.Fill;
        view.DefaultBackgroundColor = BackColor;
        Controls.Add(view);
    }

    protected override async void OnShown(EventArgs e) {
        base.OnShown(e);
        try {
            service.StartInfo = new ProcessStartInfo(Path.Combine(Application.StartupPath,"Service.exe"),"--desktop") {
                UseShellExecute=false, CreateNoWindow=true, RedirectStandardInput=true, RedirectStandardOutput=true
            };
            service.Start();
            FormClosed += delegate { if (!service.HasExited) service.StandardInput.Close(); };
            if (await service.StandardOutput.ReadLineAsync() != "ready") throw new Exception("本机服务启动失败，请检查端口 17630。");
            if (IsDisposed) return;
            service.Exited += delegate { if (IsHandleCreated) BeginInvoke(new Action(delegate { exiting=true; Close(); })); };
            service.EnableRaisingEvents=true;
            var profile=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Kanjuba","Profile");
            var env=await CoreWebView2Environment.CreateAsync(null,profile);
            if(IsDisposed)return;
            await view.EnsureCoreWebView2Async(env);
            var core=view.CoreWebView2;
            core.WebMessageReceived += (sender,args) => {
                if(!args.Source.StartsWith(Home,StringComparison.Ordinal)) return;
                string action;
                try { action=args.TryGetWebMessageAsString(); } catch(ArgumentException) { return; }
                if(action=="ready"){ready=true;return;}
                if(action=="window-state"){ReportState();return;}
                if(action=="close"){BeginInvoke(new Action(Close));return;}
                if(action=="drag-caption"){BeginInvoke(new Action(DragCaption));return;}
                if(action=="minimize"){WindowState=FormWindowState.Minimized;return;}
                if(action=="maximize"){
                    MaximizedBounds=Screen.FromControl(this).WorkingArea;
                    WindowState=WindowState==FormWindowState.Maximized?FormWindowState.Normal:FormWindowState.Maximized;
                    return;
                }
                if(!awaitingChoice)return;
                awaitingChoice=false;
                if(action=="tray"){tray.Visible=true; Hide();}
                if(action=="exit"){exiting=true;BeginInvoke(new Action(Close));}
            };
            core.NavigationCompleted += (sender,args) => { ready=args.IsSuccess; };
            core.ProcessFailed += (sender,args) => {
                if(args.ProcessFailedKind==CoreWebView2ProcessFailedKind.RenderProcessExited || args.ProcessFailedKind==CoreWebView2ProcessFailedKind.BrowserProcessExited)ready=false;
            };
            // Avoid rebuilding native drag regions when the sticky header moves.
            core.Settings.IsNonClientRegionSupportEnabled=false;
            MaximizedBounds=Screen.FromControl(this).WorkingArea;
            core.Settings.AreDefaultContextMenusEnabled=false;
            core.Settings.IsStatusBarEnabled=false;
            core.Settings.AreDevToolsEnabled=false;
            core.Settings.IsZoomControlEnabled=false;
            core.NavigationStarting += (s,a) => { a.Cancel=!a.Uri.StartsWith(Home,StringComparison.Ordinal); };
            core.NewWindowRequested += (s,a) => {
                a.Handled=true;
                if(a.Uri.StartsWith("https://github.com/842720301wh-ship-it/aiboTV",StringComparison.Ordinal))
                    Process.Start(new ProcessStartInfo(a.Uri){UseShellExecute=true});
            };
            FormWindowState previous=WindowState;
            core.ContainsFullScreenElementChanged += delegate {
                if(core.ContainsFullScreenElement){
                    previous=WindowState;
                    WindowState=FormWindowState.Normal;
                    MaximizedBounds=Screen.FromControl(this).Bounds;
                    WindowState=FormWindowState.Maximized;
                }else{
                    WindowState=FormWindowState.Normal;
                    MaximizedBounds=Screen.FromControl(this).WorkingArea;
                    WindowState=previous;
                }
            };
            core.Settings.UserAgent+=" KanjubaDesktop";
            core.Navigate(Home);
        } catch(Exception ex) {
            if(IsDisposed)return;
            MessageBox.Show(ex is WebView2RuntimeNotFoundException ? "请安装 Microsoft Edge WebView2 运行时。" : ex.Message,Text);
            Close();
        }
    }
}


