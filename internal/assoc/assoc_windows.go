//go:build windows

package assoc

import (
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"

	"golang.org/x/sys/windows/registry"
)

// File association keys live under HKEY_CURRENT_USER\Software\Classes:
// no administrator rights are needed and unassociating rolls back cleanly.
const (
	assocProgID = "mdview.markdown" // ProgID the extensions point to
	assocAppKey = `Software\Classes\Applications\mdview.exe`
	assocCfgKey = `Software\mdview\FileAssoc` // backup of previous handlers
)

// AssocExts lists the extensions this app can associate.
var AssocExts = []string{".md", ".markdown", ".mdown", ".mkd"}

// ExePath returns the absolute path of the current executable.
func ExePath() string {
	p, err := os.Executable()
	if err != nil {
		return ""
	}
	if abs, err := filepath.EvalSymlinks(p); err == nil {
		return abs
	}
	return p
}

func assocIconValue() string    { return `"` + ExePath() + `",0` }
func assocCommandValue() string { return `"` + ExePath() + `" "%1"` }

// userChoiceProgID reads the Windows UserChoice for an extension, which takes
// priority over the Software\Classes default.
func userChoiceProgID(ext string) string {
	return readValue(registry.CURRENT_USER,
		`Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\`+ext+`\UserChoice`, "ProgId")
}

// effectiveProgID returns the ProgID actually in effect for an extension.
func effectiveProgID(ext string) string {
	if v := userChoiceProgID(ext); v != "" {
		return v
	}
	return readDefault(registry.CURRENT_USER, `Software\Classes\`+ext)
}

// GetAssocState reports the association state of the managed extensions.
func GetAssocState() AssocState {
	st := AssocState{Supported: true, ExePath: ExePath(), Owner: ""}
	if st.ExePath == "" {
		st.Message = "无法定位可执行文件路径"
		return st
	}
	st.Associated = IsAssociated()
	owner := effectiveProgID(AssocExts[0])
	if owner == "" {
		return st
	}
	if strings.EqualFold(owner, assocProgID) {
		st.Owner = "mdview"
		return st
	}
	st.Owner = friendlyName(owner)
	if userChoiceProgID(AssocExts[0]) != "" {
		st.Message = "Windows 已为 .md 记录用户选择，请在「打开方式」中手动选择 mdview"
	}
	return st
}

// IsAssociated reports whether every managed extension points to mdview.
func IsAssociated() bool {
	for _, ext := range AssocExts {
		if !strings.EqualFold(effectiveProgID(ext), assocProgID) {
			return false
		}
	}
	return true
}

// AssociateMd makes mdview the default handler for the managed extensions
// and registers the file icon.
func AssociateMd() error {
	exe := ExePath()
	if exe == "" {
		return errors.New("无法定位可执行文件路径")
	}

	// 1) Write the ProgID: display name, icon, open command.
	if err := createKey(`Software\Classes\`+assocProgID, func(k registry.Key) error {
		if err := k.SetStringValue("", "Markdown 文档"); err != nil {
			return err
		}
		if err := k.SetStringValue("FriendlyTypeName", "Markdown 文档"); err != nil {
			return err
		}
		return k.SetStringValue("DefaultIcon", assocIconValue())
	}); err != nil {
		return err
	}
	if err := createKey(`Software\Classes\`+assocProgID+`\shell\open\command`, func(k registry.Key) error {
		return k.SetStringValue("", assocCommandValue())
	}); err != nil {
		return err
	}

	// 2) Register the application itself so it shows up in "Open with".
	if err := createKey(assocAppKey, func(k registry.Key) error {
		if err := k.SetStringValue("FriendlyAppName", "mdview"); err != nil {
			return err
		}
		return k.SetStringValue("DefaultIcon", assocIconValue())
	}); err != nil {
		return err
	}
	if err := createKey(assocAppKey+`\shell\open\command`, func(k registry.Key) error {
		return k.SetStringValue("", assocCommandValue())
	}); err != nil {
		return err
	}

	// 3) Back up the previous default values, restored on unassociate.
	for _, ext := range AssocExts {
		prev := readDefault(registry.CURRENT_USER, `Software\Classes\`+ext)
		if prev == "" || strings.EqualFold(prev, assocProgID) {
			continue
		}
		if readValue(registry.CURRENT_USER, assocCfgKey, ext) != "" {
			continue
		}
		if err := createKey(assocCfgKey, func(k registry.Key) error {
			return k.SetStringValue(ext, prev)
		}); err != nil {
			return err
		}
	}
	for _, ext := range AssocExts {
		if err := createKey(`Software\Classes\`+ext, func(k registry.Key) error {
			return k.SetStringValue("", assocProgID)
		}); err != nil {
			return err
		}
		// Also list under OpenWithProgids so mdview always appears in "Open with".
		if err := createKey(`Software\Classes\`+ext+`\OpenWithProgids`, func(k registry.Key) error {
			return k.SetStringValue(assocProgID, "")
		}); err != nil {
			return err
		}
	}

	notifyShell()
	// UserChoice takes priority over Software\Classes. Writing it is blocked
	// by the system hash, but deleting it is the normal "clear default" path;
	// after deletion Windows falls back to the Software\Classes default we
	// just set. If the key survives, the user must pick mdview manually.
	for _, ext := range AssocExts {
		if v := userChoiceProgID(ext); v != "" && !strings.EqualFold(v, assocProgID) {
			clearUserChoice(ext)
		}
	}
	for _, ext := range AssocExts {
		if v := userChoiceProgID(ext); v != "" && !strings.EqualFold(v, assocProgID) {
			return errors.New("已在注册表登记 mdview，但 Windows 记住了其他程序，请在文件「打开方式」中选择 mdview")
		}
	}
	return nil
}

// clearUserChoice removes the UserChoice key for an extension so Windows
// falls back to the Software\Classes default.
func clearUserChoice(ext string) {
	_ = registry.DeleteKey(registry.CURRENT_USER,
		`Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\`+ext+`\UserChoice`)
}

// UnassociateMd removes the association and restores the backed-up handler,
// or clears the default when there is no backup.
func UnassociateMd() error {
	for _, ext := range AssocExts {
		cur := readDefault(registry.CURRENT_USER, `Software\Classes\`+ext)
		if !strings.EqualFold(cur, assocProgID) {
			continue
		}
		backup := readValue(registry.CURRENT_USER, assocCfgKey, ext)
		if err := createKey(`Software\Classes\`+ext, func(k registry.Key) error {
			if backup != "" {
				return k.SetStringValue("", backup)
			}
			return deleteValue(k, "")
		}); err != nil {
			return err
		}
		deleteValueByPath(`Software\Classes\`+ext+`\OpenWithProgids`, assocProgID)
	}

	_ = deleteTree(`Software\Classes\` + assocProgID)
	_ = deleteTree(assocAppKey)
	_ = deleteTree(assocCfgKey)
	// Clear a UserChoice still pointing at mdview; when Windows protects the
	// key the user is asked to change it manually.
	for _, ext := range AssocExts {
		if strings.EqualFold(userChoiceProgID(ext), assocProgID) {
			clearUserChoice(ext)
		}
	}
	notifyShell()
	for _, ext := range AssocExts {
		if strings.EqualFold(userChoiceProgID(ext), assocProgID) {
			return errors.New("注册表关联已移除，但 Windows 仍记住 mdview，请在文件「打开方式」中改回原程序")
		}
	}
	return nil
}

// Registry helpers.

func createKey(path string, fn func(k registry.Key) error) error {
	k, _, err := registry.CreateKey(registry.CURRENT_USER, path,
		registry.QUERY_VALUE|registry.SET_VALUE|registry.CREATE_SUB_KEY)
	if err != nil {
		return fmt.Errorf("写入注册表失败 %s: %w", path, err)
	}
	defer k.Close()
	return fn(k)
}

func openKey(path string) (registry.Key, error) {
	return registry.OpenKey(registry.CURRENT_USER, path, registry.QUERY_VALUE|registry.SET_VALUE)
}

// readDefault reads a key's default value, or "" when absent.
func readDefault(root registry.Key, path string) string {
	k, err := registry.OpenKey(root, path, registry.QUERY_VALUE)
	if err != nil {
		return ""
	}
	defer k.Close()
	v, _, err := k.GetStringValue("")
	if err != nil {
		return ""
	}
	return strings.TrimSpace(v)
}

// readValue reads a string value under the given key.
func readValue(root registry.Key, path, name string) string {
	k, err := registry.OpenKey(root, path, registry.QUERY_VALUE)
	if err != nil {
		return ""
	}
	defer k.Close()
	v, _, err := k.GetStringValue(name)
	if err != nil {
		return ""
	}
	return strings.TrimSpace(v)
}

func deleteValue(k registry.Key, name string) error {
	if err := k.DeleteValue(name); err != nil && !errors.Is(err, registry.ErrNotExist) {
		return err
	}
	return nil
}

func deleteValueByPath(path, name string) {
	k, err := openKey(path)
	if err != nil {
		return
	}
	defer k.Close()
	_ = k.DeleteValue(name)
}

// deleteTree deletes a key and all its subkeys (missing keys count as success).
func deleteTree(path string) error {
	k, err := registry.OpenKey(registry.CURRENT_USER, path, registry.ENUMERATE_SUB_KEYS|registry.QUERY_VALUE)
	if err != nil {
		if errors.Is(err, registry.ErrNotExist) {
			return nil
		}
		return err
	}
	names, err := k.ReadSubKeyNames(-1)
	k.Close()
	if err == nil {
		for _, n := range names {
			_ = deleteTree(path + `\` + n)
		}
	}
	if err := registry.DeleteKey(registry.CURRENT_USER, path); err != nil && !errors.Is(err, registry.ErrNotExist) {
		return err
	}
	return nil
}

// friendlyName translates a ProgID into a user-readable program name.
func friendlyName(progID string) string {
	for _, p := range []string{`Software\Classes\` + progID, `Software\Classes\Applications\` + progID} {
		if v := readDefault(registry.CURRENT_USER, p); v != "" && !strings.HasPrefix(v, "@") {
			return v
		}
		if v := readValue(registry.CURRENT_USER, p, "FriendlyAppName"); v != "" && !strings.HasPrefix(v, "@") {
			return v
		}
	}
	return progID
}

// Shell change notification.

const (
	shcneAssocChanged = 0x08000000
	shcnfIDList       = 0x00000000
	shcnfFlush        = 0x00001000
)

// notifyShell broadcasts the association change so Explorer refreshes its
// icons right away; failure is harmless (a reboot has the same effect).
func notifyShell() {
	dll := syscall.NewLazyDLL("shell32.dll")
	proc := dll.NewProc("SHChangeNotify")
	if proc == nil || proc.Find() != nil {
		return
	}
	syscall.SyscallN(proc.Addr(),
		uintptr(shcneAssocChanged),
		uintptr(shcnfIDList|shcnfFlush),
		0,
		0)
	refreshIconCache()
}

// refreshIconCache invokes the bundled ie4uinit tool; failures are ignored.
func refreshIconCache() {
	cmd := exec.Command("ie4uinit.exe", "-show")
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	_ = cmd.Run()
}
