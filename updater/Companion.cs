using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Windows.Forms;

internal static class Companion
{
#if VAULT
    const string Title = "DEX AI STUDIOS · Private vault";
#else
    const string Title = "DEX AI STUDIOS · Bug reporter";
#endif
    static string Draft(string text) {
        return "mailto:dsdexdev@gmail.com?subject=" + Uri.EscapeDataString("DEX AI STUDIOS " + Application.ProductVersion + " bug report") + "&body=" + Uri.EscapeDataString(text);
    }
    static byte[] Protect(string text) {
        return ProtectedData.Protect(Encoding.UTF8.GetBytes(text), null, DataProtectionScope.CurrentUser);
    }
    static string Unprotect(byte[] data) {
        return Encoding.UTF8.GetString(ProtectedData.Unprotect(data,null,DataProtectionScope.CurrentUser));
    }
    [STAThread]
    static int Main(string[] args) {
        if(args.Length==1 && args[0]=="--self-test"){
#if VAULT
            return Unprotect(Protect("vault round trip"))=="vault round trip"?0:1;
#else
            return Draft("A & B").Contains("A%20%26%20B")?0:1;
#endif
        }
        Application.EnableVisualStyles();
        bool owner;
        using(var instance = new Mutex(true, "Local\\Dex-" + typeof(Companion).Assembly.GetName().Name, out owner)){
            if(!owner){MessageBox.Show("This companion is already open.",Title);return 0;}
            try{Run();return 0;}catch(Exception ex){MessageBox.Show(ex.Message,Title);return 1;}
        }
    }
    static void Run(){
        using(var window=new Form{Text=Title,Width=660,Height=440,MinimumSize=new Size(420,320),StartPosition=FormStartPosition.CenterScreen})
        using(var editor=new TextBox{Dock=DockStyle.Fill,Multiline=true,AcceptsReturn=true,ScrollBars=ScrollBars.Vertical})
        using(var info=new Label{Dock=DockStyle.Top,Height=54,Padding=new Padding(8)})
        using(var action=new Button{Dock=DockStyle.Bottom,Height=42}){
            window.Controls.Add(editor);window.Controls.Add(info);window.Controls.Add(action);
#if VAULT
            string dir=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"DEX AI STUDIOS","Vault");
            string file=Path.Combine(dir,"notebook.dpapi");
            info.Text="Private notebook · encrypted for your Windows account. Notes are not sent to the model or included in bug reports.";
            action.Text="Save encrypted notebook";
            if(File.Exists(file))editor.Text=Unprotect(File.ReadAllBytes(file));
            bool dirty=false;
            editor.TextChanged+=(s,e)=>{dirty=true;action.Enabled=true;};
            action.Enabled=false;
            action.Click+=(s,e)=>{
                string temp=null;
                try {
                    Directory.CreateDirectory(dir);temp=Path.Combine(dir,Guid.NewGuid().ToString("N")+".tmp");
                    File.WriteAllBytes(temp,Protect(editor.Text));
                    if(File.Exists(file))File.Replace(temp,file,null);else File.Move(temp,file);
                    dirty=false;action.Enabled=false;info.Text="Saved locally using Windows current-user encryption.";
                }catch(Exception ex){MessageBox.Show(ex.Message,Title);}
                finally{if(temp!=null && File.Exists(temp))File.Delete(temp);}
            };
            window.FormClosing+=(s,e)=>{if(dirty&&MessageBox.Show("Discard unsaved changes?",Title,MessageBoxButtons.YesNo)!=DialogResult.Yes)e.Cancel=true;};
#else
            info.Text="Describe what happened and how to reproduce it. The email draft goes to dsdexdev@gmail.com. No logs, chats, files or vault notes are attached.";
            editor.MaxLength=1500;action.Text="Review draft in my email app";action.Enabled=false;
            editor.TextChanged+=(s,e)=>action.Enabled=!String.IsNullOrWhiteSpace(editor.Text);
            action.Click+=(s,e)=>{try{Process.Start(new ProcessStartInfo(Draft(editor.Text)){UseShellExecute=true});}
                catch(Exception){MessageBox.Show("No email app opened. Copy your report and email it to dsdexdev@gmail.com.",Title);}};
#endif
            Application.Run(window);
        }
    }
}
