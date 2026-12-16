<?php
/**
 * Elementor widget wrapping the Zuo Universe modules.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;

/** "Zuo Universe module" widget. */
class Zuo_Elementor_Widget extends \Elementor\Widget_Base {
	/** Name. */
	public function get_name() {
		return 'zuo_module';
	}

	/** Title. */
	public function get_title() {
		return __( 'Zuo Universe module', 'zuo-universe' );
	}

	/** Icon. */
	public function get_icon() {
		return 'eicon-globe';
	}

	/** Category. */
	public function get_categories() {
		return array( 'zuo-universe' );
	}

	/** Controls. */
	protected function register_controls() {
		$this->start_controls_section( 'content', array( 'label' => __( 'Module', 'zuo-universe' ) ) );
		$this->add_control(
			'module',
			array(
				'label'   => __( 'Module', 'zuo-universe' ),
				'type'    => \Elementor\Controls_Manager::SELECT,
				'options' => zuo_modules(),
				'default' => 'economics',
			)
		);
		$this->end_controls_section();
	}

	/** Render. */
	protected function render() {
		$settings = $this->get_settings_for_display();
		zuo_render_module( sanitize_key( (string) ( $settings['module'] ?? '' ) ) );
	}
}
