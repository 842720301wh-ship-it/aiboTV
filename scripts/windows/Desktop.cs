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

    protected override void OnFormClosing(FormClosingEventArgs e) {
        if(!exiting && e.CloseReason==CloseReason.UserClosing) {
            using(var dialog=new Form {Text="看剧吧",ClientSize=new Size(348,122),StartPosition=FormStartPosition.CenterParent,
                FormBorderStyle=FormBorderStyle.FixedDialog,MaximizeBox=false,MinimizeBox=false,ShowInTaskbar=false,
                BackColor=BackColor,ForeColor=Color.White,Font=new Font("Microsoft YaHei UI",10)}) {
                dialog.Controls.Add(new Label {Text="最小化到托盘，继续同步观看记录？",AutoSize=true,Left=20,Top=21});
                var hide=new Button {Text="最小化到托盘",DialogResult=DialogResult.Yes,Bounds=new Rectangle(20,63,184,39),FlatStyle=FlatStyle.Flat,BackColor=Color.FromArgb(66,230,177),ForeColor=Color.Black};
                var quit=new Button {Text="退出",DialogResult=DialogResult.No,Bounds=new Rectangle(216,63,112,39),FlatStyle=FlatStyle.Flat};
                dialog.Controls.AddRange(new Control[]{hide,quit});
                dialog.AcceptButton=hide;
                var answer=dialog.ShowDialog(this);
                e.Cancel=answer!=DialogResult.No;
                if(answer==DialogResult.Yes) {
                    if(view.CoreWebView2!=null)view.CoreWebView2.ExecuteScriptAsync("document.querySelector('video')?.pause()");
                    tray.Visible=true;
                    Hide();
                }
            }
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
        MinimumSize = new Size(640,420);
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
                    FormBorderStyle=FormBorderStyle.None;
                    WindowState=FormWindowState.Maximized;
                }else{
                    WindowState=FormWindowState.Normal;
                    FormBorderStyle=FormBorderStyle.Sizable;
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
